import {
  ArchitectureComparisonScenario,
  KernelIndex,
  KernelSourceConfig,
} from '../types/kernelTracer';
import {
  parseCSymbols,
  parseKconfigFile,
  parseMakefileContent,
} from '../utils/kernelParsers';

export const DEFAULT_KERNEL_SOURCE_CONFIG: KernelSourceConfig = {
  mode: 'curated',
  owner: 'torvalds',
  repo: 'linux',
  ref: 'v6.12',
  loadedSubsystems: ['init', 'kernel/sched', 'mm', 'fs', 'net/core', 'ipc'],
};

const SEED_FILES: Record<string, string> = {
  'kernel/Kconfig.preempt': `choice
	prompt "Preemption Model"
	default PREEMPT_NONE

config PREEMPT_NONE
	bool "No Forced Preemption (Server)"
	help
	  This is the traditional Linux preemption model, geared towards
	  throughput. It maximizes raw compute throughput at the cost of
	  occasional scheduling latency spikes.

config PREEMPT_VOLUNTARY
	bool "Voluntary Kernel Preemption (Desktop)"
	depends on !ARCH_NO_PREEMPT
	help
	  Reduces kernel latency by adding explicit might_sleep() and
	  cond_resched() preemption points inside long kernel paths.

config PREEMPT
	bool "Preemptible Kernel (Low-Latency Desktop)"
	depends on !ARCH_NO_PREEMPT
	select PREEMPTION
	help
	  Makes all kernel code (outside spinlock critical sections)
	  preemptible so real-time audio and interactive tasks wake up fast.

endchoice

config SMP
	bool "Symmetric multi-processing support"
	depends on BROKEN_ON_SMP = n
	help
	  Enables multi-core scheduling, per-CPU runqueues, and inter-processor
	  interrupts (IPIs) across CPU cores.

config SCHED_SMT
	bool "SMT (Hyperthreading) scheduler support"
	depends on SMP
	help
	  Improves CFS/EEVDF load balancing across sibling hardware threads
	  that share physical execution cores.

config CGROUPS
	bool "Control Group support"
	select KERNFS
	help
	  Hierarchical resource accounting and CPU/memory/I/O isolation for
	  containers and systemd slices.

config MEMCG
	bool "Memory controller"
	depends on CGROUPS
	select PAGE_COUNTER
	help
	  Tracks and limits anonymous, page-cache, and kernel slab memory
	  per cgroup hierarchy.
`,

  'kernel/sched/Makefile': `obj-y += core.o fair.o clock.o wait.o
obj-$(CONFIG_SMP) += cpupri.o cpudeadline.o topology.o
obj-$(CONFIG_SCHED_SMT) += fair.o
obj-$(CONFIG_CGROUPS) += core.o
`,

  'kernel/sched/core.c': `// SPDX-License-Identifier: GPL-2.0-only
#include <linux/sched.h>
#include <linux/sched/clock.h>

void sched_init(void)
{
	unsigned long ptr = 0;

	wait_bit_init();
	calc_load_avg_init();
	init_cfs_bandwidth();
}

void scheduler_tick(void)
{
	int cpu = smp_processor_id();
	struct rq *rq = cpu_rq(cpu);
	struct task_struct *curr = rq->curr;

	update_rq_clock(rq);
	curr->sched_class->task_tick(rq, curr, 0);
	calc_global_load_tick(rq);
}

asmlinkage __visible void __sched schedule(void)
{
	struct task_struct *tsk = current;

	sched_submit_work(tsk);
	do {
		preempt_disable();
		__schedule(SM_NONE);
		sched_preempt_enable_no_resched();
	} while (need_resched());
}
EXPORT_SYMBOL(schedule);

SYSCALL_DEFINE0(sched_yield)
{
	do_sched_yield();
	return 0;
}
`,

  'kernel/sched/fair.c': `// SPDX-License-Identifier: GPL-2.0-only
#include <linux/sched.h>

static void update_curr(struct cfs_rq *cfs_rq)
{
	struct sched_entity *curr = cfs_rq->curr;
	u64 now = rq_clock_task(rq_of(cfs_rq));
	u64 delta_exec;

	if (unlikely(!curr))
		return;

	delta_exec = now - curr->exec_start;
	curr->exec_start = now;
	curr->vruntime += calc_delta_fair(delta_exec, curr);
	update_min_vruntime(cfs_rq);
}

const struct sched_class fair_sched_class = {
	.enqueue_task		= enqueue_task_fair,
	.dequeue_task		= dequeue_task_fair,
	.yield_task		= yield_task_fair,
	.pick_next_task		= pick_next_task_fair,
	.task_tick		= task_tick_fair,
};
`,

  'mm/Kconfig': `config MMU
	bool "Memory Management Unit support"
	default y
	help
	  Enables paged virtual memory, demand paging, and copy-on-write
	  address spaces across user processes.

config SLUB
	bool "SLUB (Unqueued Allocator)"
	default y
	help
	  Default per-CPU slab allocator for small kernel objects such as
	  task_struct, inode, and sk_buff descriptors.

config TRANSPARENT_HUGEPAGE
	bool "Transparent Hugepage Support"
	depends on MMU
	help
	  Maps 2 MiB / 1 GiB contiguous memory pages transparently to cut
	  TLB misses for large workloads.

config ZSWAP
	bool "Compressed cache for swap pages"
	depends on SWAP
	select ZPOOL
	help
	  Compresses anonymous pages in RAM before hitting block swap I/O.
`,

  'mm/Makefile': `obj-y += filemap.o mempool.o oom_kill.o memory.o vmalloc.o
obj-$(CONFIG_MMU) += memory.o mmap.o mprotect.o
obj-$(CONFIG_SLUB) += slub.o
obj-$(CONFIG_TRANSPARENT_HUGEPAGE) += huge_memory.o
obj-$(CONFIG_ZSWAP) += zswap.o
`,

  'mm/memory.c': `// SPDX-License-Identifier: GPL-2.0-only
#include <linux/mm.h>

void __init mm_core_init(void)
{
	mem_init();
	kmem_cache_init();
	vmalloc_init();
}

void *kmalloc(size_t size, gfp_t flags)
{
	return __kmalloc(size, flags);
}
EXPORT_SYMBOL(kmalloc);

vm_fault_t handle_mm_fault(struct vm_area_struct *vma, unsigned long address,
			   unsigned int flags, struct pt_regs *regs)
{
	vm_fault_t ret;

	if (unlikely(is_vm_hugetlb_page(vma)))
		ret = hugetlb_fault(vma->vm_mm, vma, address, flags);
	else
		ret = __handle_mm_fault(vma, address, flags);

	return ret;
}
EXPORT_SYMBOL_GPL(handle_mm_fault);
`,

  'fs/Kconfig': `config EXT4_FS
	tristate "The Extended 4 (ext4) filesystem"
	select JBD2
	select CRC32C
	help
	  Journaling Linux filesystem supporting extents, delayed allocation,
	  and fast fsck recovery.

config PROC_FS
	bool "/proc file system support"
	default y
	help
	  Virtual kernel-to-userspace filesystem exposing live process tables,
	  memory maps, and scheduler statistics under /proc.

config TMPFS
	bool "Tmpfs virtual memory filesystem support"
	depends on SHMEM
	help
	  RAM-backed POSIX filesystem backed directly by the kernel page cache.
`,

  'fs/Makefile': `obj-y += open.o read_write.o file_table.o namei.o
obj-$(CONFIG_PROC_FS) += proc/
obj-$(CONFIG_EXT4_FS) += ext4/
obj-$(CONFIG_TMPFS) += ramfs/
`,

  'fs/read_write.c': `// SPDX-License-Identifier: GPL-2.0
#include <linux/fs.h>
#include <linux/file.h>

void __init vfs_caches_init(void)
{
	dcache_init();
	inode_init();
	files_init();
}

ssize_t vfs_read(struct file *file, char __user *buf, size_t count, loff_t *pos)
{
	ssize_t ret;

	if (!(file->f_mode & FMODE_READ))
		return -EBADF;
	if (file->f_op->read)
		ret = file->f_op->read(file, buf, count, pos);
	else if (file->f_op->read_iter)
		ret = new_sync_read(file, buf, count, pos);
	else
		ret = -EINVAL;

	return ret;
}
EXPORT_SYMBOL(vfs_read);

ssize_t ksys_read(unsigned int fd, char __user *buf, size_t count)
{
	struct fd f = fdget_pos(fd);
	ssize_t ret = -EBADF;

	if (f.file) {
		ret = vfs_read(f.file, buf, count, &f.file->f_pos);
		fdput_pos(f);
	}
	return ret;
}

SYSCALL_DEFINE3(read, unsigned int, fd, char __user *, buf, size_t, count)
{
	return ksys_read(fd, buf, count);
}

SYSCALL_DEFINE3(write, unsigned int, fd, const char __user *, buf, size_t, count)
{
	return ksys_write(fd, buf, count);
}
`,

  'net/Kconfig': `menuconfig NET
	bool "Networking support"
	default y
	help
	  Core Linux networking subsystem including sockets, sk_buff packet
	  buffers, NAPI polling, and Netfilter hooks.

config INET
	bool "TCP/IP networking"
	depends on NET
	help
	  IPv4/TCP/UDP protocol stack compiled directly inside kernel space.

config BPF_SYSCALL
	bool "Enable bpf() system call"
	select ANON_INODES
	help
	  Enables programmable in-kernel eBPF bytecode verification, XDP packet
	  filtering, and dynamic kprobe tracing.
`,

  'net/core/Makefile': `obj-y += sock.o skbuff.o dev.o
obj-$(CONFIG_INET) += sock.o dev.o
obj-$(CONFIG_BPF_SYSCALL) += filter.o
`,

  'net/core/dev.c': `// SPDX-License-Identifier: GPL-2.0-or-later
#include <linux/netdevice.h>
#include <linux/skbuff.h>

struct sk_buff *alloc_skb(unsigned int size, gfp_t priority)
{
	return kmalloc(size, priority);
}
EXPORT_SYMBOL(alloc_skb);

int netif_receive_skb(struct sk_buff *skb)
{
	int ret;

	trace_netif_receive_skb_entry(skb);
	ret = netif_receive_skb_internal(skb);
	return ret;
}
EXPORT_SYMBOL(netif_receive_skb);
`,

  'ipc/Kconfig': `config SYSVIPC
	bool "System V IPC"
	help
	  Shared memory, semaphores, and message queues inside the Linux kernel.

config POSIX_MQUEUE
	bool "POSIX Message Queues"
	depends on NET
	help
	  POSIX priority message queues exposed via VFS file descriptors.
`,

  'ipc/Makefile': `obj-$(CONFIG_SYSVIPC) += util.o msg.o sem.o shm.o
obj-$(CONFIG_POSIX_MQUEUE) += mqueue.o
`,

  'ipc/msg.c': `// SPDX-License-Identifier: GPL-2.0
#include <linux/msg.h>
#include <linux/ipc.h>

SYSCALL_DEFINE4(msgsnd, int, msqid, struct msgbuf __user *, msgp, size_t, msgsz, int, msgflg)
{
	long mtype;
	return do_msgsnd(msqid, mtype, msgp->mtext, msgsz, msgflg);
}
`,

  'init/main.c': `// SPDX-License-Identifier: GPL-2.0-only
#include <linux/init.h>
#include <linux/sched.h>

asmlinkage __visible __init __no_sanitize_address void start_kernel(void)
{
	setup_arch(&command_line);
	mm_core_init();
	sched_init();
	vfs_caches_init();
	rest_init();
}
`,
};

export const SAMPLE_DOT_CONFIG = `# Automatically generated sample Linux x86_64 .config
CONFIG_MMU=y
CONFIG_SMP=y
CONFIG_SCHED_SMT=y
CONFIG_PREEMPT=y
# CONFIG_PREEMPT_NONE is not set
# CONFIG_PREEMPT_VOLUNTARY is not set
CONFIG_SLUB=y
CONFIG_TRANSPARENT_HUGEPAGE=y
CONFIG_CGROUPS=y
CONFIG_MEMCG=y
CONFIG_EXT4_FS=m
CONFIG_PROC_FS=y
CONFIG_TMPFS=y
CONFIG_NET=y
CONFIG_INET=y
CONFIG_BPF_SYSCALL=y
CONFIG_SYSVIPC=y
# CONFIG_ZSWAP is not set
`;

export const PROBLEMATIC_SAMPLE_DOT_CONFIG = `# Stress-test .config containing deprecated symbols, missing dependencies, and choice conflicts
CONFIG_MMU=y
# CONFIG_SMP is not set
CONFIG_SCHED_SMT=y
CONFIG_PREEMPT=y
CONFIG_PREEMPT_NONE=y
# CONFIG_PREEMPT_VOLUNTARY is not set
CONFIG_SLAB=y
CONFIG_SLUB=y
CONFIG_TRANSPARENT_HUGEPAGE=y
# CONFIG_CGROUPS is not set
CONFIG_MEMCG=y
CONFIG_ZSWAP=y
CONFIG_EXT4_FS=m
CONFIG_REISERFS_FS=m
CONFIG_IDE=y
CONFIG_SYSCTL_SYSCALL=y
CONFIG_FB_VESA=y
CONFIG_NET=y
CONFIG_INET=y
CONFIG_INET_LRO=y
CONFIG_BPF_SYSCALL=y
# CONFIG_BPF_SYSCALL is not set
CONFIG_PROC_FS=y
`;

export function buildCuratedKernelIndex(): KernelIndex {
  const kconfigs = [];
  const makefileRules = [];
  const cSymbols = [];
  const indexedPaths: string[] = [];
  const fileContents: Record<string, string> = {};

  for (const [path, content] of Object.entries(SEED_FILES)) {
    indexedPaths.push(path);
    fileContents[path] = content;

    const base = path.split('/').pop() ?? '';
    if (base === 'Kconfig' || base.startsWith('Kconfig.')) {
      kconfigs.push(...parseKconfigFile(content, path));
    } else if (base === 'Makefile' || base === 'Kbuild') {
      makefileRules.push(...parseMakefileContent(content, path));
    } else if (path.endsWith('.c') || path.endsWith('.h')) {
      cSymbols.push(...parseCSymbols(content, path));
    }
  }

  indexedPaths.sort();
  return {
    kconfigs,
    makefileRules,
    cSymbols,
    indexedPaths,
    fileContents,
    stats: {
      filesScanned: indexedPaths.length,
      kconfigCount: kconfigs.length,
      makefileRuleCount: makefileRules.length,
      cSymbolCount: cSymbols.length,
      indexedPathsCount: indexedPaths.length,
    },
  };
}

export const ARCHITECTURE_SCENARIOS: ArchitectureComparisonScenario[] = [
  {
    id: 'syscall_read',
    title: 'VFS File Read Syscall (read)',
    subsystemTag: 'fs · Virtual Filesystem',
    summary:
      'Compares a Linux single-address-space VFS -> ext4 -> block call inside Ring 0 / EL1 against an isolated user-space VFS + disk server IPC pipeline in a microkernel.',
    linuxPrivilegeCrossings: 2,
    microkernelIpcHops: 6,
    linuxFaultImpact: 'Bug inside ext4 or block driver executes in Ring 0 and can panic the entire kernel.',
    microkernelFaultImpact: 'Crash in VFS or filesystem server is isolated to that process and can be restarted by init.',
    steps: [
      {
        stepNumber: 1,
        title: 'User-Space Trap to Kernel',
        linuxLayer: 'User App -> Kernel Entry',
        linuxMechanism: 'SYSCALL / SVC traps once into kernel mode and enters SYSCALL_DEFINE3(read).',
        linuxFilePath: 'fs/read_write.c',
        linuxLine: 23,
        linuxSymbol: 'sys_read',
        microkernelLayer: 'User App -> Microkernel IPC',
        microkernelMechanism: 'App sends synchronous IPC message to VFS server capability endpoint.',
        privilegeBoundaryCrossed: true,
      },
      {
        stepNumber: 2,
        title: 'Virtual Filesystem Dispatch',
        linuxLayer: 'VFS Layer (Ring 0)',
        linuxMechanism: 'vfs_read() directly calls file->f_op->read_iter() via an in-kernel function pointer.',
        linuxFilePath: 'fs/read_write.c',
        linuxLine: 5,
        linuxSymbol: 'vfs_read',
        microkernelLayer: 'User-Space VFS Server (Ring 3)',
        microkernelMechanism: 'VFS server resolves file descriptor permissions and forwards IPC to ext4 server.',
        privilegeBoundaryCrossed: false,
      },
      {
        stepNumber: 3,
        title: 'Filesystem & Block Driver Access',
        linuxLayer: 'ext4 + Block Layer (Ring 0)',
        linuxMechanism: 'Page cache lookup and NVMe DMA submission execute directly in shared kernel memory.',
        linuxFilePath: 'fs/Makefile',
        linuxLine: 3,
        linuxSymbol: 'CONFIG_EXT4_FS',
        microkernelLayer: 'Microkernel -> Disk Driver Server',
        microkernelMechanism: 'Kernel validates I/O capability and wakes user-space block driver via IPC.',
        privilegeBoundaryCrossed: true,
      },
      {
        stepNumber: 4,
        title: 'Buffer Return to Caller',
        linuxLayer: 'copy_to_user -> sysret',
        linuxMechanism: 'Kernel copies page data to user pointer and returns in a single sysret.',
        linuxFilePath: 'fs/read_write.c',
        linuxLine: 25,
        linuxSymbol: 'ksys_read',
        microkernelLayer: 'Grant / Shared Memory + Reply IPC',
        microkernelMechanism: 'Driver maps DMA page grant back to VFS/caller and replies via microkernel.',
        privilegeBoundaryCrossed: true,
      },
    ],
  },
  {
    id: 'sched_tick',
    title: 'Preemptive Timer Tick & Context Switch',
    subsystemTag: 'kernel/sched · EEVDF / CFS',
    summary:
      'Shows how Linux updates virtual runtime inside the timer interrupt handler vs. how a microkernel dispatches lightweight threads and IPC fastpaths.',
    linuxPrivilegeCrossings: 2,
    microkernelIpcHops: 2,
    linuxFaultImpact: 'Corrupt runqueue state halts all CPU cores immediately.',
    microkernelFaultImpact: 'Minimal scheduler TCB state (~few thousand LoC) is small enough for formal verification (e.g., seL4).',
    steps: [
      {
        stepNumber: 1,
        title: 'Hardware Timer Interrupt',
        linuxLayer: 'APIC/Arch Timer -> scheduler_tick()',
        linuxMechanism: 'IRQ enters Ring 0 and calls scheduler_tick() directly on the per-CPU runqueue.',
        linuxFilePath: 'kernel/sched/core.c',
        linuxLine: 5,
        linuxSymbol: 'scheduler_tick',
        microkernelLayer: 'Timer IRQ -> Microkernel Core',
        microkernelMechanism: 'Minimal kernel decrements timeslice budget and checks runnable priority bitmap.',
        privilegeBoundaryCrossed: true,
      },
      {
        stepNumber: 2,
        title: 'Virtual Runtime & Fairness Accounting',
        linuxLayer: 'fair_sched_class (Ring 0)',
        linuxMechanism: 'update_curr() updates vruntime and tests whether another task has an earlier virtual deadline.',
        linuxFilePath: 'kernel/sched/fair.c',
        linuxLine: 4,
        linuxSymbol: 'update_curr',
        microkernelLayer: 'Kernel Scheduling Context',
        microkernelMechanism: 'Optional scheduling policy parameters may live in kernel fastpath or user-level policy server.',
        privilegeBoundaryCrossed: false,
      },
      {
        stepNumber: 3,
        title: 'Context Switch Execution',
        linuxLayer: '__schedule() -> context_switch()',
        linuxMechanism: 'Switches mm/CR3 and CPU registers directly in kernel address space.',
        linuxFilePath: 'kernel/sched/core.c',
        linuxLine: 15,
        linuxSymbol: 'schedule',
        microkernelLayer: 'Kernel TCB Switch',
        microkernelMechanism: 'Microkernel swaps page-table root and restores target user thread registers.',
        privilegeBoundaryCrossed: true,
      },
    ],
  },
  {
    id: 'page_fault',
    title: 'Virtual Memory Page Fault',
    subsystemTag: 'mm · Demand Paging & COW',
    summary:
      'Contrasts Linux in-kernel VMA + page-table walk with a microkernel forwarding page faults to an external user-space pager over IPC.',
    linuxPrivilegeCrossings: 2,
    microkernelIpcHops: 4,
    linuxFaultImpact: 'Out-of-memory or bad page table mutation impacts all processes sharing kernel space.',
    microkernelFaultImpact: 'External pager failure only stalls the processes mapped to that user-space pager.',
    steps: [
      {
        stepNumber: 1,
        title: 'MMU Exception Trap',
        linuxLayer: 'CPU #PF -> handle_mm_fault()',
        linuxMechanism: 'Hardware trap jumps to fault handler, walks Maple Tree VMAs, and calls handle_mm_fault().',
        linuxFilePath: 'mm/memory.c',
        linuxLine: 4,
        linuxSymbol: 'handle_mm_fault',
        microkernelLayer: 'CPU #PF -> Microkernel Fault IPC',
        microkernelMechanism: 'Microkernel catches fault address and sends fault IPC to thread’s registered user-space pager.',
        privilegeBoundaryCrossed: true,
      },
      {
        stepNumber: 2,
        title: 'Frame Allocation & Backing Fill',
        linuxLayer: 'Page Allocator + VFS Page Cache',
        linuxMechanism: 'Buddy allocator + page cache directly supply physical frame inside the same kernel.',
        linuxFilePath: 'mm/Makefile',
        linuxLine: 2,
        linuxSymbol: 'CONFIG_MMU',
        microkernelLayer: 'User-Space Pager Server (Ring 3)',
        microkernelMechanism: 'Pager reads backing block (via FS IPC) and picks a frame capability to map.',
        privilegeBoundaryCrossed: true,
      },
      {
        stepNumber: 3,
        title: 'PTE Update & Instruction Retry',
        linuxLayer: 'set_pte_at() -> iret/eret',
        linuxMechanism: 'Kernel writes PTE and resumes faulting instruction.',
        linuxFilePath: 'mm/Kconfig',
        linuxLine: 1,
        linuxSymbol: 'MMU',
        microkernelLayer: 'Map Capability Reply -> Resume',
        microkernelMechanism: 'Microkernel validates pager capability, writes PTE, and unblocks faulting thread.',
        privilegeBoundaryCrossed: true,
      },
    ],
  },
  {
    id: 'net_rx',
    title: 'Network Packet Ingress (NIC RX)',
    subsystemTag: 'net/core · sk_buff & NAPI',
    summary:
      'Compares Linux zero-hop NAPI -> netif_receive_skb -> TCP/IP stack against a user-space network stack server receiving DMA ring descriptors.',
    linuxPrivilegeCrossings: 2,
    microkernelIpcHops: 5,
    linuxFaultImpact: 'NIC driver or protocol parser memory corruption compromises full kernel.',
    microkernelFaultImpact: 'NIC driver and TCP/IP stack run isolated in user space; restartable without reboot.',
    steps: [
      {
        stepNumber: 1,
        title: 'NIC DMA & Poll Trigger',
        linuxLayer: 'NIC IRQ -> NAPI Poll (Ring 0)',
        linuxMechanism: 'Driver allocates sk_buff via SLUB and raises NET_RX_SOFTIRQ.',
        linuxFilePath: 'net/core/dev.c',
        linuxLine: 5,
        linuxSymbol: 'netif_receive_skb',
        microkernelLayer: 'NIC IRQ Notification -> Net Driver Server',
        microkernelMechanism: 'Microkernel converts hardware IRQ into async notification bit to user-space NIC server.',
        privilegeBoundaryCrossed: true,
      },
      {
        stepNumber: 2,
        title: 'Protocol Parsing & Socket Enqueue',
        linuxLayer: 'IPv4/TCP Stack (Ring 0)',
        linuxMechanism: 'Packet traverses Netfilter hooks, IP routing, and TCP state machine in zero-copy sk_buff.',
        linuxFilePath: 'net/Kconfig',
        linuxLine: 8,
        linuxSymbol: 'CONFIG_INET',
        microkernelLayer: 'User-Space TCP/IP Stack Server',
        microkernelMechanism: 'Packet buffer shared via bounded ring buffer to TCP/IP process and target socket client.',
        privilegeBoundaryCrossed: true,
      },
    ],
  },
  {
    id: 'driver_io',
    title: 'Device Driver Fault & Upgrade Boundary',
    subsystemTag: 'drivers · Kernel Modules vs Servers',
    summary:
      'Illustrates the architectural trade-off between Linux loadable kernel modules (.ko in Ring 0) and isolated user-space device servers.',
    linuxPrivilegeCrossings: 2,
    microkernelIpcHops: 4,
    linuxFaultImpact: 'Even loadable .ko modules share full kernel address space—an out-of-bounds write crashes the OS.',
    microkernelFaultImpact: 'IOMMU + capability isolation restricts DMA and MMIO strictly to the driver server.',
    steps: [
      {
        stepNumber: 1,
        title: 'Driver Registration & MMIO Mapping',
        linuxLayer: 'module_init / Kconfig tristate (=m)',
        linuxMechanism: 'insmod links .ko symbols directly against EXPORT_SYMBOL() tables inside Ring 0.',
        linuxFilePath: 'init/main.c',
        linuxLine: 5,
        linuxSymbol: 'start_kernel',
        microkernelLayer: 'User-Space Driver Launch',
        microkernelMechanism: 'Root server grants driver process only the specific MMIO page & IRQ capabilities.',
        privilegeBoundaryCrossed: true,
      },
      {
        stepNumber: 2,
        title: 'Runtime Crash Recovery',
        linuxLayer: 'Kernel Oops / Panic',
        linuxMechanism: 'Uncaught NULL pointer dereference triggers kernel oops or full system panic.',
        linuxFilePath: 'ipc/msg.c',
        linuxLine: 5,
        linuxSymbol: 'sys_msgsnd',
        microkernelLayer: 'Supervisor Fault Endpoint Restart',
        microkernelMechanism: 'Microkernel traps fault and notifies supervisor process to respawn the driver cleanly.',
        privilegeBoundaryCrossed: true,
      },
    ],
  },
];
