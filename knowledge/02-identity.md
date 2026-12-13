# Physical identity and hard links
Count a physical extent once on its backing volume. Multiple paths, mount
points or hard links can refer to those same bytes. Do not release the extent
until the last link and open handle are gone and the blocks can be reused.
A rename on one volume may reuse the extent. A copy across volumes needs a
separate allocation on the destination while the source still exists.
When identity or reclamation is uncertain, retain the bytes in the plan or
withhold the recommendation.
