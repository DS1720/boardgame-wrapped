param(
  [Parameter(Mandatory = $true)][string]$StatePath,
  [Parameter(Mandatory = $true)][string]$ReadyPath
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

[System.Windows.Forms.Application]::EnableVisualStyles()

$form = New-Object System.Windows.Forms.Form
$form.Text = 'Board Game Wrapped'
$form.StartPosition = 'CenterScreen'
$form.Size = New-Object System.Drawing.Size(460, 190)
$form.MinimumSize = $form.Size
$form.MaximumSize = $form.Size
$form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::FixedDialog
$form.MaximizeBox = $false
$form.MinimizeBox = $false
$form.ControlBox = $false
$form.TopMost = $true
$form.BackColor = [System.Drawing.Color]::FromArgb(24, 27, 21)

$heading = New-Object System.Windows.Forms.Label
$heading.Text = 'Updating Board Game Wrapped'
$heading.Location = New-Object System.Drawing.Point(24, 20)
$heading.Size = New-Object System.Drawing.Size(400, 30)
$heading.ForeColor = [System.Drawing.Color]::FromArgb(242, 244, 236)
$heading.Font = New-Object System.Drawing.Font('Segoe UI', 14, [System.Drawing.FontStyle]::Bold)
$form.Controls.Add($heading)

$message = New-Object System.Windows.Forms.Label
$message.Text = 'Starting the installer…'
$message.Location = New-Object System.Drawing.Point(26, 62)
$message.Size = New-Object System.Drawing.Size(400, 24)
$message.ForeColor = [System.Drawing.Color]::FromArgb(206, 211, 198)
$message.Font = New-Object System.Drawing.Font('Segoe UI', 10)
$form.Controls.Add($message)

$progress = New-Object System.Windows.Forms.ProgressBar
$progress.Location = New-Object System.Drawing.Point(26, 103)
$progress.Size = New-Object System.Drawing.Size(392, 12)
$progress.Style = [System.Windows.Forms.ProgressBarStyle]::Marquee
$progress.MarqueeAnimationSpeed = 24
$form.Controls.Add($progress)

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 400
$timer.Add_Tick({
  try {
    if (-not [System.IO.File]::Exists($StatePath)) { return }
    $state = Get-Content -LiteralPath $StatePath -Raw | ConvertFrom-Json
    if ($state.phase -eq 'complete' -or $state.phase -eq 'error') {
      $timer.Stop()
      $form.Close()
      return
    }
    if ($state.phase -eq 'installing') {
      if ($state.version) { $heading.Text = "Updating to version $($state.version)" }
      switch ($state.step) {
        'stopping' { $message.Text = 'Finishing active work…' }
        'launching' { $message.Text = 'Installing the update. This window will close when the app is ready.' }
        'failed' { $timer.Stop(); $form.Close(); return }
        default { $message.Text = 'Installing the update…' }
      }
    }
  } catch {
    # A partially written status file is retried on the next timer tick.
  }
})

$form.Add_Shown({
  [System.IO.File]::WriteAllText($ReadyPath, 'ready')
  $timer.Start()
})
$form.Add_FormClosed({ $timer.Stop(); $timer.Dispose() })
[void]$form.ShowDialog()
