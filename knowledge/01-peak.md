# Peak storage before release
An installation plan fits only when every volume keeps its reserve at every
step. Compute its budget as free bytes at the start minus the reserve. Charge
all new allocations before giving back any bytes released in the same step.
For instance, an existing four GiB archive and its seven GiB extraction need
eleven GiB at the handoff, even if the archive disappears immediately after
extraction. Seven GiB of final output alone cannot establish a fit.
