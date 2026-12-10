# AWS Daily Resource Monitoring & Reporting System

A practical AWS Cloud & DevOps portfolio project that collects AWS resource inventory and monitoring metrics using AWS CLI and Bash Shell Scripting, generates daily JSON and CSV reports, and presents the collected information through a web dashboard.

---

## 1. Project Overview

In real-world cloud environments, organizations manage multiple AWS resources such as EC2 instances, Lambda functions, S3 buckets, and IAM users.

Manually checking these resources every day can be time-consuming.

This project aims to simplify that process by using Linux shell scripts and AWS CLI to collect AWS resource information, process the results, and generate reports.

### Main Objectives

- Automate AWS resource information collection through scripts.
- Monitor EC2 instance information.
- Collect EC2 CPU utilization metrics from CloudWatch.
- Retrieve Lambda, S3, and IAM inventory information.
- Generate daily JSON and CSV reports.
- Prepare structured data for a web dashboard.
- Practice Linux administration, AWS IAM, AWS CLI, and Bash scripting.

---

## 2. Technologies Used

| Technology | Purpose |
|---|---|
| AWS EC2 | Linux environment for running the project |
| AWS IAM Role | Secure authentication from EC2 to AWS services |
| AWS CLI | Communicate with AWS services |
| Amazon CloudWatch | Retrieve EC2 CPU utilization metrics |
| Amazon S3 | Store AWS objects and provide bucket inventory |
| Ubuntu Linux | Project execution environment |
| Bash | Automation and resource collection scripts |
| jq | Process and transform JSON data |
| JSON | Store structured resource information |
| CSV | Generate report data |
| HTML | Dashboard structure |
| CSS | Dashboard styling |
| JavaScript | Dashboard data handling |
| Python HTTP Server | Serve the dashboard locally |
| SSH | Secure remote connection and port forwarding |
| Git and GitHub | Version control and project publishing |

---

## 3. Project Architecture

The project follows this workflow:

```text
                  AWS ACCOUNT
                       |
       +---------------+---------------+
       |               |               |
      EC2            Lambda            S3
       |               |               |
       +---------------+---------------+
                       |
                      IAM
                       |
                EC2 IAM Role
                       |
                       v
              UBUNTU EC2 INSTANCE
                       |
                   AWS CLI
                       |
              Bash Collection Scripts
                       |
       +---------------+---------------+
       |               |               |
     EC2.sh         lambda.sh         s3.sh
       |               |               |
       +---------------+---------------+
                       |
                  iam.sh
                       |
                cloudwatch.sh
                       |
                       v
                 JSON RAW DATA
                       |
                      jq
                       |
                       v
               report.sh
                       |
               +-------+-------+
               |               |
           JSON Report     CSV Report
               |               |
               +-------+-------+
                       |
               dashboard-data.sh
                       |
                       v
                latest.json
                manifest.json
                       |
                       v
                WEB DASHBOARD
```

### How the System Works

1. AWS resources are created and managed in the AWS account.
2. An IAM role is attached to the Ubuntu EC2 instance.
3. AWS CLI uses the attached role for authentication.
4. Bash scripts communicate with AWS services.
5. Resource information is saved as JSON files.
6. jq processes the collected JSON information.
7. The report script generates daily JSON and CSV reports.
8. The dashboard data script prepares data for the frontend.
9. HTML, CSS, and JavaScript display the collected information.

---

## 4. Project Directory Structure

```text
aws-daily-monitor/
│
├── config/
│   └── config.env.example
│
├── dashboard/
│   ├── assets/
│   ├── css/
│   │   └── style.css
│   ├── js/
│   │   └── dashboard.js
│   └── index.html
│
├── data/
│   └── raw/
│       ├── ec2.json
│       ├── ec2-cpu.json
│       ├── lambda.json
│       ├── s3.json
│       ├── iam-users.json
│       └── iam-roles.json
│
├── logs/
│   └── monitor.log
│
├── reports/
│   ├── archive/
│   ├── daily/
│   ├── latest.json
│   └── manifest.json
│
├── scripts/
│   ├── common.sh
│   ├── ec2.sh
│   ├── lambda.sh
│   ├── s3.sh
│   ├── iam.sh
│   ├── cloudwatch.sh
│   ├── report.sh
│   ├── dashboard-data.sh
│   ├── main.sh
│   └── email.sh
│
├── tests/
│   └── test_scripts.sh
│
├── .gitignore
├── LICENSE
└── README.md
```

Note: Some placeholder files and directories are included in the current project structure. An existing filename does not necessarily mean its functionality has been implemented.

---

## 5. Script Responsibilities

### common.sh

Provides shared project paths and logging functionality.

Responsibilities:
- Identify the project directory.
- Set the log directory.
- Create the log directory when necessary.
- Write timestamped log messages.

### ec2.sh

Collects EC2 instance information using:

```bash
aws ec2 describe-instances
```

Collected information:
- Instance ID
- Instance state
- Instance type
- Availability Zone
- Public IP address

Output:

```text
data/raw/ec2.json
```

### lambda.sh

Collects Lambda function inventory using:

```bash
aws lambda list-functions
```

Collected information:
- Function name
- Runtime
- Last modified date
- Memory size
- Timeout

Output:

```text
data/raw/lambda.json
```

### s3.sh

Collects S3 bucket information using:

```bash
aws s3api list-buckets
```

Collected information:
- Bucket name
- Bucket creation date

Output:

```text
data/raw/s3.json
```

### iam.sh

Collects IAM users and roles.

AWS commands:

```bash
aws iam list-users
aws iam list-roles
```

Outputs:

```text
data/raw/iam-users.json
data/raw/iam-roles.json
```

### cloudwatch.sh

Collects EC2 CPU utilization metrics using:

```bash
aws cloudwatch get-metric-statistics
```

Current implementation:
- Metric: CPUUtilization
- Namespace: AWS/EC2
- Period: 3600 seconds
- Statistic: Average
- Time range: Previous 24 hours
- Target: Configured EC2 instance

Output:

```text
data/raw/ec2-cpu.json
```

The current script uses a configured EC2 instance ID. Update that configuration before using the script with a different instance.

### report.sh

Processes the collected raw JSON data using jq.

Generates:
- Daily JSON report
- Daily CSV report
- EC2 resource summary
- Lambda function count
- S3 bucket count
- IAM user and role counts
- CloudWatch CPU metric information

Output:

```text
reports/daily/
```

### dashboard-data.sh

Prepares the collected information for the frontend.

Generates:

```text
reports/latest.json
reports/manifest.json
```

These files provide the dashboard with the latest resource information and report references.

---

## 6. AWS Authentication and IAM

This project uses an IAM role attached to the EC2 instance instead of hardcoding AWS access keys inside scripts.

### Authentication Workflow

```text
Ubuntu EC2 Instance
        |
        v
Attached IAM Role
        |
        v
AWS Temporary Credentials
        |
        v
AWS CLI
        |
        v
AWS Services
```

### Verify AWS Authentication

```bash
aws sts get-caller-identity
```

### Check AWS Region

```bash
aws configure get region
```

### Important Security Practices

- Prefer IAM roles for EC2-based applications.
- Avoid hardcoding access keys and secret keys.
- Use least-privilege IAM permissions.
- Do not publish AWS credentials.
- Do not expose private SSH keys.
- Do not make monitoring buckets public.

The IAM role must have the required read permissions for the AWS services used by the scripts.

---

## 7. Installation and Prerequisites

Required environment:

- Ubuntu Linux
- AWS account
- Running EC2 instance
- Appropriate IAM role
- AWS CLI
- jq
- Python 3
- Git

### Install AWS CLI

```bash
sudo apt update
sudo apt install -y unzip curl
```

Install AWS CLI using the official AWS installation instructions:

https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html

Verify:

```bash
aws --version
```

### Install jq

```bash
sudo apt install -y jq
```

Verify:

```bash
jq --version
```

### Verify Python

```bash
python3 --version
```

---

## 8. Running the Project

Move to the project directory:

```bash
cd ~/aws-daily-monitor
```

Make the scripts executable:

```bash
chmod +x scripts/*.sh
```

### Step 1: Verify AWS Access

```bash
aws sts get-caller-identity
```

### Step 2: Collect EC2 Information

```bash
./scripts/ec2.sh
```

### Step 3: Collect Lambda Information

```bash
./scripts/lambda.sh
```

### Step 4: Collect S3 Information

```bash
./scripts/s3.sh
```

### Step 5: Collect IAM Information

```bash
./scripts/iam.sh
```

### Step 6: Collect CloudWatch Metrics

```bash
./scripts/cloudwatch.sh
```

### Step 7: Generate Daily Reports

```bash
./scripts/report.sh
```

### Step 8: Prepare Dashboard Data

```bash
./scripts/dashboard-data.sh
```

Run the collection scripts before generating reports because the report generator requires the raw JSON files.

---

## 9. Verify Generated Data

View EC2 data:

```bash
jq . data/raw/ec2.json
```

View Lambda data:

```bash
jq . data/raw/lambda.json
```

View S3 data:

```bash
jq . data/raw/s3.json
```

View IAM users:

```bash
jq . data/raw/iam-users.json
```

View IAM roles:

```bash
jq . data/raw/iam-roles.json
```

View CloudWatch metrics:

```bash
jq . data/raw/ec2-cpu.json
```

View the latest dashboard data:

```bash
jq . reports/latest.json
```

View the report manifest:

```bash
jq . reports/manifest.json
```

List generated reports:

```bash
ls -lh reports/daily/
```

---

## 10. Dashboard Access

The dashboard is served through a local Python HTTP server on the Ubuntu EC2 instance.

### Start the Server on Ubuntu

```bash
cd ~/aws-daily-monitor
python3 -m http.server 8080 --bind 127.0.0.1
```

Keep this terminal running.

### Create an SSH Tunnel from Your Local Computer

Run this command in a separate PowerShell window:

```powershell
ssh -i "YOUR_EC2_KEY.pem" -L 8080:127.0.0.1:8080 ubuntu@YOUR_EC2_PUBLIC_IP
```

Replace:
- YOUR_EC2_KEY.pem with your SSH private key path.
- YOUR_EC2_PUBLIC_IP with your EC2 public IP.

Keep the SSH connection open.

### Open the Dashboard

Visit:

```text
http://localhost:8080/dashboard/
```

The dashboard is accessed through the SSH tunnel. The Python server is bound to localhost on the EC2 instance rather than exposed directly to the public internet.

---

## 11. Logging and Troubleshooting

View recent logs:

```bash
tail -n 30 logs/monitor.log
```

Watch logs continuously:

```bash
tail -f logs/monitor.log
```

Check script permissions:

```bash
ls -l scripts/
```

Check AWS authentication:

```bash
aws sts get-caller-identity
```

Check the current region:

```bash
aws configure get region
```

Check whether jq is installed:

```bash
jq --version
```

If a report cannot be generated, first verify that all required raw JSON files exist:

```bash
ls -lh data/raw/
```

If the dashboard shows old data, regenerate the reports and dashboard data, then refresh the browser.

---

## 12. Security Considerations

Security is important when monitoring cloud infrastructure.

This project follows these practices:

1. IAM role-based authentication.
2. No AWS access keys embedded in scripts.
3. Private S3 bucket configuration.
4. S3 Block Public Access enabled on the project bucket.
5. SSH-based dashboard access.
6. Sensitive files excluded from source control through .gitignore.

Before publishing this repository, inspect all files for:
- AWS account IDs
- Public IP addresses
- Private IP addresses
- IAM role ARNs
- Access keys and secret keys
- SSH private keys
- Sensitive infrastructure information

Never upload real raw AWS inventory data or private credentials to a public repository.

---

## 13. Current Implementation Status

### Implemented

- AWS EC2 resource inventory collection.
- AWS Lambda function inventory collection.
- Amazon S3 bucket inventory collection.
- IAM users and roles collection.
- EC2 CPU metric collection through CloudWatch.
- Daily JSON report generation.
- Daily CSV report generation.
- Dashboard JSON data generation.
- HTML/CSS/JavaScript dashboard.
- IAM role-based AWS authentication.
- Local dashboard access through SSH tunneling.

### Planned Enhancements

- Automated daily execution using cron.
- Historical report archival in S3.
- Email notifications.
- Additional CloudWatch metrics.
- Secure dashboard deployment.
- Automated testing and validation.

These are planned improvements and are not claimed as completed features.

---

## 14. Future Improvements

Possible future improvements include:

- Schedule monitoring at a fixed daily time.
- Upload generated reports to a private S3 bucket.
- Configure email notifications for report delivery.
- Add resource health and threshold alerts.
- Add more CloudWatch metrics.
- Introduce automated testing.
- Improve error handling and retry logic.
- Deploy the dashboard through a secure hosting solution.

---

## 15. Learning Outcomes

Through this project, I am gaining practical experience in:

- AWS cloud resource management.
- EC2 instance administration.
- IAM roles and permissions.
- AWS CLI operations.
- Linux command-line administration.
- Bash shell scripting.
- JSON processing using jq.
- CloudWatch metric collection.
- S3 bucket management.
- Report generation.
- Dashboard integration.
- SSH and secure remote access.
- Git and GitHub project management.

---

## 16. Project Purpose

This project is developed as a hands-on learning and portfolio project to understand how Linux automation and AWS services can work together in a practical cloud monitoring workflow.

The goal is to build a foundation in AWS Cloud and DevOps practices through real resource collection, data processing, reporting, and dashboard integration.
