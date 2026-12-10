#!/bin/bash

source "$(dirname "$0")/common.sh"

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
DATA_DIR="$PROJECT_DIR/data/raw"
REPORT_DIR="$PROJECT_DIR/reports/daily"

mkdir -p "$REPORT_DIR"

DATE=$(date '+%Y-%m-%d')
REPORT_FILE="$REPORT_DIR/daily-report-$DATE.json"

log_message "Starting daily report generation..."

# Check required files
for file in ec2.json lambda.json s3.json iam-users.json iam-roles.json ec2-cpu.json
do
    if [ ! -f "$DATA_DIR/$file" ]; then
        log_message "ERROR: Missing file $file"
        exit 1
    fi
done

# Generate combined JSON report
jq -n \
    --arg date "$DATE" \
    --slurpfile ec2 "$DATA_DIR/ec2.json" \
    --slurpfile lambda "$DATA_DIR/lambda.json" \
    --slurpfile s3 "$DATA_DIR/s3.json" \
    --slurpfile users "$DATA_DIR/iam-users.json" \
    --slurpfile roles "$DATA_DIR/iam-roles.json" \
    --slurpfile cpu "$DATA_DIR/ec2-cpu.json" \
    '{
        report_date: $date,
        ec2: {
            total: ($ec2[0] | length),
            running: ([$ec2[0][] | select(.[1] == "running")] | length),
            stopped: ([$ec2[0][] | select(.[1] == "stopped")] | length),
            instances: $ec2[0]
        },
        lambda: {
            total: ($lambda[0] | length),
            functions: $lambda[0]
        },
        s3: {
            total: ($s3[0] | length),
            buckets: $s3[0]
        },
        iam: {
            total_users: ($users[0] | length),
            total_roles: ($roles[0] | length)
        },
        cloudwatch: $cpu[0]
    }' > "$REPORT_FILE"

if [ $? -eq 0 ]; then
    log_message "Daily report generated successfully."
    log_message "Report saved: $REPORT_FILE"
else
    log_message "ERROR: Report generation failed."
    exit 1
fi

# Generate CSV report

CSV_FILE="$REPORT_DIR/daily-report-$DATE.csv"

echo "Metric,Value" > "$CSV_FILE"

jq -r '
[
    ["Report Date", .report_date],
    ["Total EC2 Instances", (.ec2.total | tostring)],
    ["Running EC2 Instances", (.ec2.running | tostring)],
    ["Stopped EC2 Instances", (.ec2.stopped | tostring)],
    ["Lambda Functions", (.lambda.total | tostring)],
    ["S3 Buckets", (.s3.total | tostring)],
    ["IAM Users", (.iam.total_users | tostring)],
    ["IAM Roles", (.iam.total_roles | tostring)],
    ["CPU Average (%)",
        (if (.cloudwatch.Datapoints | length) > 0
         then ([.cloudwatch.Datapoints[].Average] | add / length | tostring)
         else "No data"
         end)
    ]
] | .[] | @csv
' "$REPORT_FILE" >> "$CSV_FILE"

if [ $? -eq 0 ]; then
    log_message "CSV report generated successfully."
    log_message "CSV saved: $CSV_FILE"
else
    log_message "ERROR: CSV generation failed."
    exit 1
fi
