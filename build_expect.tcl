spawn bubblewrap build
expect {
  "regenerate your project" {
    send "y\r"
    exp_continue
  }
  "versionName" {
    send "\r"
    exp_continue
  }
  "versionCode" {
    send "\r"
    exp_continue
  }
  "Password for the Key Store" {
    send "android\r"
    exp_continue
  }
  "Password for the Key" {
    send "android\r"
    exp_continue
  }
  eof
}
