# Allocation units and boundary decisions
A GiB is 1073741824 bytes. A GB is 1000000000 bytes. Ask which unit the
source meant. Use allocated byte counts or defensible upper bounds that
include allocation rounding, metadata and temporary copies. With a budget
of 11811160064 bytes, exactly 11811160064 fits and 11811160065 fails.
Round display values only after making the integer comparison. Compressed
file length is a poor substitute for expanded size.
