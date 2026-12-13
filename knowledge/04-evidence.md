# Evidence boundary for a storage preflight
An agent needs the same snapshot for all free-space values, physical volume
identifiers, reserve requirements, new byte estimates, release conditions and
dependencies. Use decimal strings of bytes, including for exact zero. A null
amount means missing evidence. Report the missing fields instead of assuming
zero. Reject cycles, duplicate releases, an unforced write before release,
or references to unknown storage. Repeat the measurement if other jobs
change the available space.
