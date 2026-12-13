# Crossed transfers and incompatible optima
Two volumes each have six GiB of spendable space. Each of two transfers
allocates six GiB of scratch on one volume and six GiB of permanent output
on the other, releasing only its scratch. Reversing the direction defines
the second transfer. Whichever runs second needs scratch on the volume
already holding permanent output. The separate minima are both six, yet no
joint schedule fits. Use this counterexample to test a scheduling agent.
