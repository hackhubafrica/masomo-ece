import React, { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { MpuCourseCode, MpuLabType } from '../../types/microprocessor';
import { StudyNote } from '../../types/notes';
import { SearchHighlightTarget } from '../../types/knowledgeGraph';
import { BinaryMultiplierTensorLab } from './BinaryMultiplierTensorLab';
import { KernelTracerView } from '../kernel/KernelTracerView';
import { CpuBusFlowLab } from './CpuBusFlowLab';
import { Decoder74LS138Lab } from './Decoder74LS138Lab';
import { ESP32PeripheralLab } from './ESP32PeripheralLab';
import { IntelArchitectureLab } from './IntelArchitectureLab';
import { IntelX86IsaLab } from './IntelX86IsaLab';
import { InterruptControllerLab } from './InterruptControllerLab';
import { PeripheralsAndAppsBench } from './PeripheralsAndAppsBench';
import { PipeliningHazardsLab } from './PipeliningHazardsLab';
import { TimingAndInterruptLab } from './TimingAndInterruptLab';
import { Z80InterruptLatencyLab } from './Z80InterruptLatencyLab';
import { Z80StepperBench } from './Z80StepperBench';

interface MpuLabsViewProps {
  course: MpuCourseCode;
  activeLab: MpuLabType;
  onSelectLab: (lab: MpuLabType) => void;
  onOpenTheory: (subTab?: 'principles' | 'isa' | 'timeline' | 'essays') => void;
  onSaveNote?: (note: StudyNote) => void;
  onOpenNotes?: () => void;
  highlightTarget?: SearchHighlightTarget | null;
}

const LAB_CATALOG: Record<
  MpuCourseCode,
  { id: MpuLabType; title: string; subtitle: string }[]
> = {
  ece382: [
    {
      id: MpuLabType.CPU_BUS_FLOW,
      title: '1. CPU Buses & Word Flow',
      subtitle: 'PC/MAR/MDR/IR/ALU state transitions',
    },
    {
      id: MpuLabType.Z80_STEPPER,
      title: '2. Z80 Assembly & Stack Stepper',
      subtitle: 'Live registers, flags, SP & Exam Q1(d)',
    },
    {
      id: MpuLabType.MACHINE_TIMING,
      title: '3. Machine Cycle Timing & Wait States',
      subtitle: 'M1 fetch, Read/Write, I/O & T-states',
    },
    {
      id: MpuLabType.MEMORY_DECODER,
      title: '4. 74LS138 Memory Allocation Map',
      subtitle: '2732 EPROM & 6116 SRAM bank decoding',
    },
    {
      id: MpuLabType.INTERRUPT_LATENCY,
      title: '5. Z80 Interrupt Latency',
      subtitle: 'Hardware INT̅/NMI̅ vs 8255 Port C polling',
    },
    {
      id: MpuLabType.INTERRUPT_CONTROLLER,
      title: '6. Interrupt Controller Lab',
      subtitle: 'IM 0/1/2 vectors & PIO/8255 daisy-chain',
    },
    {
      id: MpuLabType.ESP32_PERIPHERALS,
      title: '7. ESP32 GPIO, PWM & ADC Lab',
      subtitle: 'DevKit v1 pin rules, LEDC scope & 12-bit SAR ADC',
    },
    {
      id: MpuLabType.INTEL_X86_ISA,
      title: '8. Intel x86 ISA Lab',
      subtitle: '8086 segmentation, IA-32 & 8th Gen x86-64 paging',
    },
    {
      id: MpuLabType.MULTIPLIER_TENSOR_LAB,
      title: '9. Binary Multiplier, Wallace & Tensor Core Lab',
      subtitle: '6-T AND cell, 4/8-bit array, Wallace 3:2 tree & Tensor MAC',
    },
  ],
  ece481: [
    {
      id: MpuLabType.PIO_DECODER,
      title: '1. 74LS138 + Z80 PIO / EPROM Map',
      subtitle: 'CAT II Q3 & Exam Q3/Q6 (84H–87H)',
    },
    {
      id: MpuLabType.INTERRUPTS_DEBOUNCE,
      title: '2. Interrupts (IM 0–2) & NAND Debounce',
      subtitle: 'RST 30H (F7H) circuit & 74LS00 SR latch',
    },
    {
      id: MpuLabType.PERIPHERALS_8255_8253,
      title: '3. 8255 PPI, 8253 PIT & Keypad→7-Seg',
      subtitle: 'Exam Q7 Z80 PIO, control words & counts',
    },
    {
      id: MpuLabType.APPLICATIONS_ADC_STEPPER,
      title: '4. ADC/DAC & 4-Phase Stepper Motor',
      subtitle: 'Quantization LSB, wave/full/half-step drive',
    },
    {
      id: MpuLabType.INTERRUPT_LATENCY,
      title: '5. Z80 Interrupt Latency',
      subtitle: 'Hardware INT̅/NMI̅ vs 8255 Port C polling',
    },
    {
      id: MpuLabType.INTERRUPT_CONTROLLER,
      title: '6. Interrupt Controller Lab',
      subtitle: 'IM 0/1/2 vectors & PIO/8255 daisy-chain',
    },
    {
      id: MpuLabType.ESP32_PERIPHERALS,
      title: '7. ESP32 GPIO, PWM & ADC Lab',
      subtitle: 'DevKit v1 pin rules, LEDC scope & 12-bit SAR ADC',
    },
    {
      id: MpuLabType.INTEL_X86_ISA,
      title: '8. Intel x86 ISA Lab',
      subtitle: '8086 segmentation, IA-32 & 8th Gen x86-64 paging',
    },
    {
      id: MpuLabType.INTEL_ARCHITECTURE,
      title: '9. Intel Architecture Lab',
      subtitle: 'x86-64 calling convention, pipeline & branch prediction',
    },
    {
      id: MpuLabType.PIPELINING_HAZARDS,
      title: '10. Pipelining Hazards Lab',
      subtitle: 'RAW/Load-Use/Control hazards, stepper & manual NOP injection',
    },
    {
      id: MpuLabType.LINUX_KERNEL_TRACER,
      title: '11. Linux Kernel Source & Call Graph Tracer',
      subtitle: 'D3 call hierarchy, Kconfig->C trace, .config & GitHub source links',
    },
    {
      id: MpuLabType.MULTIPLIER_TENSOR_LAB,
      title: '12. Binary Multiplier, Wallace & Tensor Core Lab',
      subtitle: '6-T AND cell, array multiplier, pipelined Wallace tree & ExaFLOP Tensor Cores',
    },
  ],
};

export const MpuLabsView: React.FC<MpuLabsViewProps> = ({
  course,
  activeLab,
  onSelectLab,
  onOpenTheory,
  onSaveNote,
  onOpenNotes,
  highlightTarget,
}) => {
  const is382 = course === 'ece382';
  const catalog = LAB_CATALOG[course];
  const [highlightedLabId, setHighlightedLabId] = useState<string | null>(null);

  useEffect(() => {
    if (highlightTarget && highlightTarget.course === course) {
      setHighlightedLabId(highlightTarget.targetId);
      const scrollTimer = window.setTimeout(() => {
        document
          .getElementById(`mpu-lab-card-${course}-${highlightTarget.targetId}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
      const clearTimer = window.setTimeout(() => {
        setHighlightedLabId((cur) => (cur === highlightTarget.targetId ? null : cur));
      }, 4500);
      return () => {
        window.clearTimeout(scrollTimer);
        window.clearTimeout(clearTimer);
      };
    }
  }, [highlightTarget, course]);

  const activeBorder = is382
    ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/35'
    : 'border-amber-600 bg-amber-50/70 dark:bg-amber-950/35';
  const highlightRing = is382
    ? 'ring-2 ring-indigo-500 dark:ring-indigo-400'
    : 'ring-2 ring-amber-500 dark:ring-amber-400';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 dark:text-slate-50">
            {is382 ? 'ECE 382 Interactive Microprocessor Labs' : 'ECE 481 Interactive Interfacing Labs'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {is382
              ? 'Visualize CPU bus transfers, step live Z80 machine code, inspect T-state timing, and decode EPROM/SRAM banks.'
              : 'Verify 74LS138 port maps (84H–87H), test IM 0 RST 30H hardware vectors, simulate NAND key debouncers, and control 8255/8253/Stepper devices.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenTheory('essays')}
          className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 shrink-0"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>Past Paper Theory</span>
        </button>
      </div>

      {/* Lab Selector Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {catalog.map((item) => {
          const active = activeLab === item.id;
          const isHighlighted = highlightedLabId === item.id;
          return (
            <button
              key={item.id}
              id={`mpu-lab-card-${course}-${item.id}`}
              type="button"
              onClick={() => onSelectLab(item.id)}
              className={`cursor-pointer rounded-xl border p-3.5 text-left transition-all ${
                active ? activeBorder : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              } ${isHighlighted ? `${highlightRing} ring-offset-1 dark:ring-offset-slate-950` : ''}`}
            >
              <div className="text-xs font-bold text-slate-950 dark:text-slate-50">{item.title}</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{item.subtitle}</div>
            </button>
          );
        })}
      </div>

      {/* Active Lab Canvas */}
      <div
        className={`rounded-2xl transition-all ${
          highlightedLabId === activeLab
            ? `${highlightRing} ring-offset-2 dark:ring-offset-slate-950 p-1 -m-1`
            : ''
        }`}
      >
      {activeLab === MpuLabType.CPU_BUS_FLOW && <CpuBusFlowLab />}
      {activeLab === MpuLabType.Z80_STEPPER && (
        <Z80StepperBench
          initialPresetId={is382 ? 'ece382_alu_flags' : 'exam_q1d_stack'}
          showRegistersSidePanel
          showMachineCycleViewer
        />
      )}
      {activeLab === MpuLabType.MACHINE_TIMING && (
        <TimingAndInterruptLab initialSubMode="timing" />
      )}
      {activeLab === MpuLabType.MEMORY_DECODER && (
        <Decoder74LS138Lab initialPresetId="ece382_sram_2k" />
      )}
      {activeLab === MpuLabType.PIO_DECODER && (
        <Decoder74LS138Lab initialPresetId="exam_q6_cat2_q3_pio" />
      )}
      {activeLab === MpuLabType.INTERRUPTS_DEBOUNCE && (
        <TimingAndInterruptLab initialSubMode="interrupts" />
      )}
      {activeLab === MpuLabType.PERIPHERALS_8255_8253 && (
        <PeripheralsAndAppsBench initialSubTab="keypad_pio" />
      )}
      {activeLab === MpuLabType.APPLICATIONS_ADC_STEPPER && (
        <PeripheralsAndAppsBench initialSubTab="adc_stepper" />
      )}
      {activeLab === MpuLabType.INTERRUPT_LATENCY && <Z80InterruptLatencyLab />}
      {activeLab === MpuLabType.INTERRUPT_CONTROLLER && <InterruptControllerLab />}
      {activeLab === MpuLabType.ESP32_PERIPHERALS && <ESP32PeripheralLab />}
      {activeLab === MpuLabType.INTEL_X86_ISA && <IntelX86IsaLab />}
      {activeLab === MpuLabType.INTEL_ARCHITECTURE && <IntelArchitectureLab />}
      {activeLab === MpuLabType.PIPELINING_HAZARDS && <PipeliningHazardsLab />}
      {activeLab === MpuLabType.LINUX_KERNEL_TRACER && (
        <KernelTracerView
          activeCourse={course}
          onSaveNote={onSaveNote ?? (() => {})}
          onOpenNotes={onOpenNotes ?? (() => {})}
        />
      )}
      {activeLab === MpuLabType.MULTIPLIER_TENSOR_LAB && (
        <BinaryMultiplierTensorLab
          activeCourse={course}
          onSaveNote={onSaveNote}
          onOpenNotes={onOpenNotes}
        />
      )}
      </div>
    </div>
  );
};
