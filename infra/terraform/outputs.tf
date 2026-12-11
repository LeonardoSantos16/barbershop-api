data "aws_caller_identity" "current" {}

output "account_id" {
  description = "Conta AWS em que o Terraform está aplicando (000000000000 no emulador)."
  value       = data.aws_caller_identity.current.account_id
}


output "vpc_id" {
  value = aws_vpc.main.id
}

output "public_subnet_ids" {
  value = [for subnet in aws_subnet.public : subnet.id]
}

output "private_subnet_ids" {
  value = [for subnet in aws_subnet.private : subnet.id]
}

output "security_group_ids" {
  value = {
    alb  = aws_security_group.alb.id
    task = aws_security_group.task.id
    rds  = aws_security_group.rds.id
  }
}
