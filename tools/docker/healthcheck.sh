#!/bin/sh
wget --no-verbose --tries=1 --spider http://localhost:3000/api/config || exit 1
