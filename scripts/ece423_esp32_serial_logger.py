#%% ECE 423 — Bandpass Digital Modulation & BER Simulation (Spyder)
import numpy as np
import matplotlib.pyplot as plt
from scipy.special import erfc

def q_func(x):
    return 0.5 * erfc(x / np.sqrt(2.0))

N_BITS = 120000  # Divisible by 4 for 16-QAM
rng = np.random.default_rng(42)
bits = rng.integers(0, 2, size=N_BITS)
eb_no_db = np.arange(0, 15, 1)

ber_bpsk, ber_qpsk, ber_16qam = [], [], []

# Gray-coded 4-PAM map for 16-QAM I/Q axes: 00->-3, 01->-1, 11->+1, 10->+3
pam4_map = {(0, 0): -3.0, (0, 1): -1.0, (1, 1): 1.0, (1, 0): 3.0}
norm_16qam = np.sqrt(10.0) # Average symbol energy Es = 10 -> unit energy

for db in eb_no_db:
    eb_n0 = 10 ** (db / 10.0)

    # 1. BPSK (k=1): s in {-1, +1}, sigma^2 = N0/2 = 1/(2*Eb/N0)
    s_bpsk = 2.0 * bits - 1.0
    sigma_b = np.sqrt(1.0 / (2.0 * eb_n0))
    r_bpsk = s_bpsk + rng.normal(0, sigma_b, size=N_BITS)
    ber_bpsk.append(np.mean((r_bpsk > 0).astype(int) != bits))

    # 2. QPSK (k=2): I, Q each carry 1 bit with Es=2*Eb
    b_pairs = bits.reshape(-1, 2)
    i_qpsk = 2.0 * b_pairs[:, 0] - 1.0
    q_qpsk = 2.0 * b_pairs[:, 1] - 1.0
    r_i = i_qpsk + rng.normal(0, sigma_b, size=len(i_qpsk))
    r_q = q_qpsk + rng.normal(0, sigma_b, size=len(q_qpsk))
    err_q = np.sum((r_i > 0) != b_pairs[:, 0]) + np.sum((r_q > 0) != b_pairs[:, 1])
    ber_qpsk.append(err_q / N_BITS)

    # 3. 16-QAM (k=4): Es = 4*Eb => N0/2 = 1/(8*Eb/N0) per dimension
    b4 = bits.reshape(-1, 4)
    i_sym = np.array([pam4_map[(a, b)] for a, b in b4[:, 0:2]]) / norm_16qam
    q_sym = np.array([pam4_map[(a, b)] for a, b in b4[:, 2:4]]) / norm_16qam
    sigma_q = np.sqrt(1.0 / (8.0 * eb_n0))
    ri_16 = (i_sym + rng.normal(0, sigma_q, size=len(i_sym))) * norm_16qam
    rq_16 = (q_sym + rng.normal(0, sigma_q, size=len(q_sym))) * norm_16qam

    def demap_pam4(v):
        # Returns (bit0, bit1) using thresholds -2, 0, +2
        b0 = (v > 0).astype(int)
        b1 = (np.abs(v) < 2.0).astype(int)
        return b0, b1

    di0, di1 = demap_pam4(ri_16)
    dq0, dq1 = demap_pam4(rq_16)
    err16 = (
        np.sum(di0 != b4[:, 0]) + np.sum(di1 != b4[:, 1]) +
        np.sum(dq0 != b4[:, 2]) + np.sum(dq1 != b4[:, 3])
    )
    ber_16qam.append(err16 / N_BITS)

#%% Cell 2: Plot Simulated vs Theoretical Waterfall Curves
eb_lin = 10 ** (eb_no_db / 10.0)
plt.figure(figsize=(9, 6))
plt.semilogy(eb_no_db, q_func(np.sqrt(2 * eb_lin)), "k-", label="Theory BPSK / QPSK")
plt.semilogy(eb_no_db, ber_bpsk, "o", color="#0284c7", label="Sim BPSK")
plt.semilogy(eb_no_db, ber_qpsk, "s", color="#059669", label="Sim QPSK")
plt.semilogy(eb_no_db, 0.75 * q_func(np.sqrt(0.8 * eb_lin)), "r--", label="Theory 16-QAM")
plt.semilogy(eb_no_db, ber_16qam, "^", color="#d97706", label="Sim 16-QAM")
plt.ylim(1e-5, 1)
plt.grid(True, which="both", ls=":")
plt.xlabel("Eb / N0 (dB)")
plt.ylabel("Bit Error Probability (Pb)")
plt.title("ECE 423 Simulated vs Theoretical BER Waterfall")
plt.legend()
plt.tight_layout()
plt.show()
