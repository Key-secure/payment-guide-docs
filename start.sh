#!/bin/bash

cd "$(dirname "$0")/toc-manual" || exit 1
nohup mint dev --port 7888 > mintlify.log 2>&1 &
