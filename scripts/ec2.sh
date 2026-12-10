#!/bin/bash

# Load common functions
source "$(dirname "$0")/common.sh"

# Project paths
DATA_DIR="$(dirname "$0")/../data/raw"

# Create output directory if it does not exist
mkdir -p "$DATA_DIR"

echo "Collecting EC2 instance information..."

# Collect EC2 instance details
aws ec2 describe-instances \
    --query 'Reservations[].Instances[].[InstanceId,State.Name,InstanceType,Placement.AvailabilityZone,PublicIpAddress]' \
    --output json \
    > "$DATA_DIR/ec2.json"

if [ $? -eq 0 ]; then
    echo "EC2 information collected successfully."
    echo "Saved to: $DATA_DIR/ec2.json"
else
    echo "Error: Failed to collect EC2 information."
    exit 1
fi
