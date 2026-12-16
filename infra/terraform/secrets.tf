locals {
  db_users = toset(["owner", "app"])
}

ephemeral "random_password" "db" {
  for_each = local.db_users

  length  = 32
  special = false
}

resource "aws_secretsmanager_secret" "db" {
  for_each = local.db_users

  name                    = "${var.project}/db/${each.key}"
  description             = "Password of the barbershop_${each.key} database role"
  recovery_window_in_days = 0
}

resource "aws_secretsmanager_secret_version" "db" {
  for_each = local.db_users

  secret_id                = aws_secretsmanager_secret.db[each.key].id
  secret_string_wo         = ephemeral.random_password.db[each.key].result
  secret_string_wo_version = 1
}
