variable "region" {
  type    = string
  default = "us-east-1"
}

variable "project" {
  type    = string
  default = "barbershop-api"
}

variable "vpc_cidr" {
  type    = string
  default = "10.0.0.0/16"
}

variable "az_count" {
  type    = number
  default = 2
}

variable "app_port" {
  type    = number
  default = 3000
}

variable "db_port" {
  type    = number
  default = 5432
}
