#!/bin/bash

source "$(dirname "$0")/common.sh"

DATA_DIR="$(dirname "$0")/../data/raw"

mkdir -p "$DATA_DIR"

log_message "Collecting IAM user information..."

aws iam list-users \
    --query 'Users[].[UserName,CreateDate,PasswordLastUsed]' \
    --output json \
    > "$DATA_DIR/iam-users.json"

if [ $? -ne 0 ]; then
    log_message "ERROR: Failed to collect IAM users."
    exit 1
fi

log_message "Collecting IAM role information..."

aws iam list-roles \
    --query 'Roles[].[RoleName,CreateDate,Arn]' \
    --output json \
    > "$DATA_DIR/iam-roles.json"

if [ $? -ne 0 ]; then
    log_message "ERROR: Failed to collect IAM roles."
    exit 1
fi

log_message "IAM information collected successfully."
