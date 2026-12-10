#!/bin/bash

source "$(dirname "$0")/common.sh"

DATA_DIR="$(dirname "$0")/../data/raw"

mkdir -p "$DATA_DIR"

log_message "Collecting S3 bucket information..."

aws s3api list-buckets \
    --query 'Buckets[].[Name,CreationDate]' \
    --output json \
    > "$DATA_DIR/s3.json"

if [ $? -eq 0 ]; then
    log_message "S3 bucket information collected successfully."
else
    log_message "ERROR: Failed to collect S3 information."
    exit 1
fi
