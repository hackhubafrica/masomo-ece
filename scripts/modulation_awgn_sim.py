"""
ECE 423 Digital Communication Systems
Monte Carlo Simulation of BPSK, QPSK, Binary DPSK, and 16-QAM over AWGN
Generates:
  Figure 1: Received I/Q Constellation Diagrams at Eb/N0 = 10 dB
  Figure 2: Simulated vs. Theoretical BER vs. Eb/N0 Curves
"""

import numpy as np
import matplotlib.pyplot as plt
from scipy.special import erfc


def q_func(x):
    """Standard Gaussian Q-function: Q(x) = 0.5 * erfc(x / sqrt(2))."""
    return 0.5 * erfc(x / np.sqrt(2.0))


def add_awgn(symbols, eb_n0_db, bits_per_symbol):
    """
    Adds complex AWGN to unit-energy baseband symbols (Es = 1).
    Since Es = k * Eb and Es = 1, N0 = 1 / (k * Eb/N0).
    Each orthogonal dimension (I and Q) gets noise variance N0 / 2.
    """
    eb_n0_lin = 10.0 ** (eb_n0_db / 10.0)
    n0 = 1.0 / (bits_per_symbol * eb_n0_lin)
    noise_std = np.sqrt(n0 / 2.0)
    noise = noise_std * (
        np.random.randn(*symbols.shape) + 1j * np.random.randn(*symbols.shape)
    )
    return symbols + noise


# =====================================================================
# 1. MODULATORS & DEMODULATORS (Normalized to Average Symbol Energy Es=1)
# =====================================================================

def sim_bpsk(bits, eb_n0_db, return_rx=False):
    # Map 0 -> -1, 1 -> +1 (Unit energy Es = 1)
    tx_symbols = 2.0 * bits - 1.0 + 0j
    rx_symbols = add_awgn(tx_symbols, eb_n0_db, bits_per_symbol=1)
    rx_bits = (np.real(rx_symbols) >= 0.0).astype(int)
    ber = np.mean(rx_bits != bits)
    return (ber, rx_symbols, tx_symbols) if return_rx else ber


def sim_qpsk(bits, eb_n0_db, return_rx=False):
    # Ensure even number of bits; 2 bits per symbol (Gray coded)
    num_syms = len(bits) // 2
    b = bits[: 2 * num_syms].reshape(num_syms, 2)
    # 0 -> -1, 1 -> +1 on I and Q, scaled by 1/sqrt(2) so Es = 1
    i_comp = 2.0 * b[:, 0] - 1.0
    q_comp = 2.0 * b[:, 1] - 1.0
    tx_symbols = (i_comp + 1j * q_comp) / np.sqrt(2.0)

    rx_symbols = add_awgn(tx_symbols, eb_n0_db, bits_per_symbol=2)

    rx_b0 = (np.real(rx_symbols) >= 0.0).astype(int)
    rx_b1 = (np.imag(rx_symbols) >= 0.0).astype(int)
    rx_bits = np.column_stack((rx_b0, rx_b1)).ravel()
    ber = np.mean(rx_bits != bits[: 2 * num_syms])
    return (ber, rx_symbols, tx_symbols) if return_rx else ber


def sim_dpsk(bits, eb_n0_db, return_rx=False):
    # Differential encoding: phase changes by pi when bit == 1, 0 when bit == 0
    # Equivalently, differential symbols d[n] = d[n-1] * (1 - 2*bits[n])
    phase_steps = 1.0 - 2.0 * bits  # bit 0 -> +1, bit 1 -> -1
    tx_symbols = np.empty(len(bits) + 1, dtype=complex)
    tx_symbols[0] = 1.0 + 0j  # Initial reference symbol
    tx_symbols[1:] = np.cumprod(phase_steps)

    rx_symbols = add_awgn(tx_symbols, eb_n0_db, bits_per_symbol=1)

    # Non-coherent differential detection: Re{ r[n] * conj(r[n-1]) }
    decision_metric = np.real(rx_symbols[1:] * np.conj(rx_symbols[:-1]))
    rx_bits = (decision_metric < 0.0).astype(int)
    ber = np.mean(rx_bits != bits)
    return (ber, rx_symbols[1:], tx_symbols[1:]) if return_rx else ber


def sim_16qam(bits, eb_n0_db, return_rx=False):
    # Ensure multiple of 4 bits; 4 bits per symbol (Gray coded 4-PAM on I & Q)
    num_syms = len(bits) // 4
    b = bits[: 4 * num_syms].reshape(num_syms, 4)

    # Gray mapping for 2 bits -> PAM levels {-3, -1, +1, +3}:
    # 00 -> -3, 01 -> -1, 11 -> +1, 10 -> +3
    def gray_2bit_to_pam(b_msb, b_lsb):
        sign = 2.0 * b_msb - 1.0          # 0 -> -1, 1 -> +1
        mag = 3.0 - 2.0 * b_lsb           # 0 -> 3,  1 -> 1
        return sign * mag

    i_pam = gray_2bit_to_pam(b[:, 0], b[:, 1])
    q_pam = gray_2bit_to_pam(b[:, 2], b[:, 3])

    # Average energy of {-3,-1,+1,+3} on I and Q is E[(I^2 + Q^2)] = 5 + 5 = 10
    norm_factor = np.sqrt(10.0)
    tx_symbols = (i_pam + 1j * q_pam) / norm_factor

    rx_symbols = add_awgn(tx_symbols, eb_n0_db, bits_per_symbol=4)

    # Un-normalize received signal to slice at {-2, 0, +2}
    rx_i = np.real(rx_symbols) * norm_factor
    rx_q = np.imag(rx_symbols) * norm_factor

    def pam_to_gray_2bit(val):
        b_msb = (val >= 0.0).astype(int)
        b_lsb = (np.abs(val) < 2.0).astype(int)
        return b_msb, b_lsb

    rx_b0, rx_b1 = pam_to_gray_2bit(rx_i)
    rx_b2, rx_b3 = pam_to_gray_2bit(rx_q)
    rx_bits = np.column_stack((rx_b0, rx_b1, rx_b2, rx_b3)).ravel()
    ber = np.mean(rx_bits != bits[: 4 * num_syms])
    return (ber, rx_symbols, tx_symbols) if return_rx else ber


# =====================================================================
# 2. MAIN MONTE CARLO SIMULATION & PLOTTING
# =====================================================================

if __name__ == "__main__":
    np.random.seed(42)  # Reproducible results

    num_bits = 400_000  # Divisible by 4; gives smooth BER down to ~10^-5
    bits = np.random.randint(0, 2, size=num_bits)

    eb_n0_db_range = np.arange(0, 15, 1)  # 0 dB to 14 dB
    eb_n0_lin_range = 10.0 ** (eb_n0_db_range / 10.0)

    # Storage for simulated BER
    ber_bpsk_sim = np.zeros_like(eb_n0_db_range, dtype=float)
    ber_qpsk_sim = np.zeros_like(eb_n0_db_range, dtype=float)
    ber_dpsk_sim = np.zeros_like(eb_n0_db_range, dtype=float)
    ber_16qam_sim = np.zeros_like(eb_n0_db_range, dtype=float)

    print("Running AWGN Monte Carlo simulation...")
    for idx, snr_db in enumerate(eb_n0_db_range):
        ber_bpsk_sim[idx] = sim_bpsk(bits, snr_db)
        ber_qpsk_sim[idx] = sim_qpsk(bits, snr_db)
        ber_dpsk_sim[idx] = sim_dpsk(bits, snr_db)
        ber_16qam_sim[idx] = sim_16qam(bits, snr_db)

    # Theoretical BER formulas over AWGN
    ber_bpsk_th = q_func(np.sqrt(2.0 * eb_n0_lin_range))
    ber_qpsk_th = q_func(np.sqrt(2.0 * eb_n0_lin_range))
    ber_dpsk_th = 0.5 * np.exp(-eb_n0_lin_range)
    ber_16qam_th = (3.0 / 4.0) * q_func(np.sqrt((4.0 / 5.0) * eb_n0_lin_range))

    # -----------------------------------------------------------------
    # FIGURE 1: Constellation Diagrams at Fixed Eb/N0 = 10 dB
    # -----------------------------------------------------------------
    const_snr_db = 10.0
    sample_bits = bits[:8000]  # 2,000+ symbols for clear scatter plots

    _, rx_bpsk, tx_bpsk = sim_bpsk(sample_bits, const_snr_db, return_rx=True)
    _, rx_qpsk, tx_qpsk = sim_qpsk(sample_bits, const_snr_db, return_rx=True)
    _, rx_dpsk, tx_dpsk = sim_dpsk(sample_bits, const_snr_db, return_rx=True)
    _, rx_16qam, tx_16qam = sim_16qam(sample_bits, const_snr_db, return_rx=True)

    fig1, axes = plt.subplots(2, 2, figsize=(10, 9))
    fig1.suptitle(
        f"Received I/Q Constellations over AWGN ($E_b/N_0 = {const_snr_db:.0f}$ dB, Normalized $E_s = 1$)",
        fontsize=13,
        fontweight="bold",
    )

    constellations = [
        (axes[0, 0], rx_bpsk, tx_bpsk, "BPSK (1 bit/sym)"),
        (axes[0, 1], rx_qpsk, tx_qpsk, "QPSK (2 bits/sym)"),
        (axes[1, 0], rx_dpsk, tx_dpsk, "Binary DPSK (1 bit/sym)"),
        (axes[1, 1], rx_16qam, tx_16qam, "16-QAM (4 bits/sym)"),
    ]

    for ax, rx, tx, title in constellations:
        ax.scatter(
            np.real(rx), np.imag(rx), s=8, alpha=0.35, color="royalblue", label="Received"
        )
        ideal_pts = np.unique(np.round(tx, 6))
        ax.scatter(
            np.real(ideal_pts),
            np.imag(ideal_pts),
            s=80,
            color="crimson",
            marker="x",
            linewidths=2,
            label="Ideal",
        )
        ax.axhline(0, color="gray", linewidth=0.8, linestyle="--")
        ax.axvline(0, color="gray", linewidth=0.8, linestyle="--")
        ax.set_title(title, fontweight="bold")
        ax.set_xlabel("In-Phase (I)")
        ax.set_ylabel("Quadrature (Q)")
        ax.set_xlim(-1.6, 1.6)
        ax.set_ylim(-1.6, 1.6)
        ax.set_aspect("equal")
        ax.grid(True, linestyle=":", alpha=0.6)
        ax.legend(loc="upper right", fontsize=8)

    plt.tight_layout()

    # -----------------------------------------------------------------
    # FIGURE 2: BER vs. Eb/N0 Performance Curves
    # -----------------------------------------------------------------
    fig2, ax2 = plt.subplots(figsize=(9, 6))

    # Plot theoretical curves (solid/dashed lines)
    ax2.semilogy(eb_n0_db_range, ber_bpsk_th, "k-", linewidth=1.8, label="BPSK / QPSK (Theory)")
    ax2.semilogy(eb_n0_db_range, ber_dpsk_th, "g--", linewidth=1.8, label="Binary DPSK (Theory)")
    ax2.semilogy(eb_n0_db_range, ber_16qam_th, "r-.", linewidth=1.8, label="16-QAM (Theory)")

    # Overlay Monte Carlo simulation markers
    ax2.semilogy(eb_n0_db_range, ber_bpsk_sim, "bo", markersize=6, label="BPSK (Sim)")
    ax2.semilogy(eb_n0_db_range, ber_qpsk_sim, "c^", markersize=6, label="QPSK (Sim)")
    ax2.semilogy(eb_n0_db_range, ber_dpsk_sim, "gs", markersize=6, label="DPSK (Sim)")
    ax2.semilogy(eb_n0_db_range, ber_16qam_sim, "rd", markersize=6, label="16-QAM (Sim)")

    ax2.set_title("BER Performance Comparison over AWGN Channel", fontsize=13, fontweight="bold")
    ax2.set_xlabel("$E_b / N_0$ (dB)", fontsize=11)
    ax2.set_ylabel("Bit Error Rate (BER)", fontsize=11)
    ax2.set_xlim(0, 14)
    ax2.set_ylim(1e-5, 1)
    ax2.grid(True, which="both", linestyle="--", alpha=0.6)
    ax2.legend(loc="lower left", fontsize=9, ncol=2)

    plt.tight_layout()
    plt.show()
    print("Simulation complete.")