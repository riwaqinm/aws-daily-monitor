#!/bin/bash

source "$(dirname "$0")/common.sh"

DATA_DIR="$(dirname "$0")/../data/raw"

mkdir -p "$DATA_DIR"

log_message "Collecting Lambda function information..."

aws lambda list-functions \
    --query 'Functions[].[FunctionName,Runtime,LastModified,MemorySize,Timeout]' \
    --output json \
    > "$DATA_DIR/lambda.json"

if [ $? -eq 0 ]; then
    log_message "Lambda information collected successfully."
else
    log_message "ERROR: Failed to collect Lambda information."
    exit 1
fi
