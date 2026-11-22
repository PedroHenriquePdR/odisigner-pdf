#!/usr/bin/env bash
# Debian packages are distributed as standalone downloads until the project has its own APT channel.
echo 'Odisigner PDF has no APT repository to build or verify. Use the standalone .deb release asset.' >&2
exit 1
