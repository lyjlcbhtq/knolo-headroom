# Installation example with an avoidable spike
The staging volume starts with fourteen GiB free and reserves two. The
library starts with eleven GiB free and reserves two. Fetch four, expand seven
before releasing four, then publish seven to the library before releasing
seven from staging. The five GiB index can be built any time after fetching
and is removed after publishing and indexing. Indexing before expansion
raises the staging peak to sixteen. Deferring indexing until after publishing
keeps it to eleven. The same seven GiB model lands in either plan.
