data "aws_caller_identity" "current" {}

output "account_id" {
  description = "Conta AWS em que o Terraform está aplicando (000000000000 no emulador)."
  value       = data.aws_caller_identity.current.account_id
}
