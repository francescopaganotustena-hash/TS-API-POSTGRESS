#!/bin/sh
wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/local/meta || exit 1
