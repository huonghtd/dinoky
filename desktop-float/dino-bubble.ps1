# Dino Thu k� � Bi?u tu?ng n?i g?n nh? tr�n m�n h�nh Windows
# Thu?n WPF (kh�ng VBS, kh�ng bi�n d?ch m� Win32) d? th�n thi?n tuy?t d?i v?i tr�nh di?t virus.
# - B?m v�o ch� Dino -> m? c?a s? Dino to�n m�n h�nh (d�ng d�ng b?n Chrome d� dang nh?p).
# - Khi b?m X t?t c?a s? Dino -> ch� Dino n?i v?n lu�n ? d�, b?m l?i l� m? l?i ngay!
# - Gi? chu?t tr�i k�o d? di chuy?n v? tr� � Chu?t ph?i d? ?n/tho�t.

$ErrorActionPreference = 'SilentlyContinue'

Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# Ngan m? tr�ng nhi?u bi?u tu?ng
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Local\DinoFloatingIconV2", [ref]$createdNew)
if (-not $createdNew) { exit 0 }

$ScriptDir    = Split-Path -Parent $MyInvocation.MyCommand.Path
$TransPngPath = Join-Path $ScriptDir "dino-transparent.png"
$ConfigPath   = Join-Path $env:LOCALAPPDATA "DinoSecretaryFloat\bubble-pos.json"
$DinoUrl      = "https://YOUR-PROJECT-ID.web.app"

New-Item -ItemType Directory -Force -Path (Split-Path -Parent $ConfigPath) | Out-Null

$Pos = @{ X = -1; Y = -1 }
if (Test-Path $ConfigPath) {
    try {
        $saved = Get-Content -Raw $ConfigPath | ConvertFrom-Json
        if ($null -ne $saved.X) { $Pos.X = [double]$saved.X }
        if ($null -ne $saved.Y) { $Pos.Y = [double]$saved.Y }
    } catch {}
}

function Save-BubblePos {
    try { $Pos | ConvertTo-Json | Set-Content -Path $ConfigPath -Encoding UTF8 } catch {}
}

# T�m Chrome (uu ti�n b?n ch? d� c�i & dang nh?p), d? ph�ng Edge
$ChromeExe = @(
    "C:\Program Files\Google\Chrome\Application\chrome.exe",
    "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

$EdgeExe = @(
    "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "C:\Program Files\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

function Open-DinoApp {
    # Th? k�ch ho?t c?a s? Dino dang m? (n?u c�) b?ng WScript.Shell AppActivate
    try {
        $ws = New-Object -ComObject WScript.Shell
        if ($ws.AppActivate("Dino - Thu k�")) {
            return
        }
    } catch {}

    # N?u chua m? (ho?c v?a b?m X t?t) -> m? l?i c?a s? Dino to�n m�n h�nh ngay!
    if ($ChromeExe) {
        Start-Process -FilePath $ChromeExe -ArgumentList "--app=$DinoUrl","--start-maximized" -WindowStyle Maximized
    } elseif ($EdgeExe) {
        Start-Process -FilePath $EdgeExe -ArgumentList "--app=$DinoUrl","--start-maximized" -WindowStyle Maximized
    } else {
        Start-Process $DinoUrl
    }
}

# N?p ?nh Dino n?n trong su?t v�o b? nh?
$wpfImgSource = $null
if (Test-Path $TransPngPath) {
    try {
        $bytes = [System.IO.File]::ReadAllBytes($TransPngPath)
        $ms = New-Object System.IO.MemoryStream(,$bytes)
        $bmp = New-Object System.Windows.Media.Imaging.BitmapImage
        $bmp.BeginInit()
        $bmp.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
        $bmp.StreamSource = $ms
        $bmp.EndInit()
        $bmp.Freeze()
        $ms.Dispose()
        $wpfImgSource = $bmp
    } catch {}
}

# Giao di?n bi?u tu?ng Dino tr�n n?i kh�ng n?n (ho?c n?n trong su?t c� d? b�ng m?m)
$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        WindowStyle="None"
        AllowsTransparency="True"
        Background="Transparent"
        Topmost="True"
        ShowInTaskbar="False"
        ResizeMode="NoResize"
        Width="78" Height="78"
        Cursor="Hand"
        ToolTip="Dino Thu k� � B?m d? m? to�n m�n h�nh � K�o d? di chuy?n � Chu?t ph?i d? d�ng">
  <Grid Margin="8" Background="#01000000">
    <Image x:Name="DinoImg" Width="62" Height="62" Stretch="Uniform"
           RenderOptions.BitmapScalingMode="HighQuality">
      <Image.Effect>
        <DropShadowEffect Color="#000000" BlurRadius="10" ShadowDepth="2" Opacity="0.28" Direction="270"/>
      </Image.Effect>
    </Image>
  </Grid>
</Window>
"@

$reader = New-Object System.Xml.XmlNodeReader ([xml]$xaml)
$win = [Windows.Markup.XamlReader]::Load($reader)
$dinoImg = $win.FindName("DinoImg")
if ($null -ne $wpfImgSource) {
    $dinoImg.Source = $wpfImgSource
}

# Ph�ng nh? khi r� chu?t qua
$dinoImg.RenderTransformOrigin = New-Object System.Windows.Point(0.5, 0.5)
$scale = New-Object System.Windows.Media.ScaleTransform(1.0, 1.0)
$dinoImg.RenderTransform = $scale
$win.Add_MouseEnter({ $scale.ScaleX = 1.09; $scale.ScaleY = 1.09 })
$win.Add_MouseLeave({ $scale.ScaleX = 1.0;  $scale.ScaleY = 1.0  })

# V? tr� g�c du?i ph?i m�n h�nh
$wa = [System.Windows.SystemParameters]::WorkArea
if ($Pos.X -ge 0 -and $Pos.Y -ge 0 -and $Pos.X -lt $wa.Right -and $Pos.Y -lt $wa.Bottom) {
    $win.Left = $Pos.X
    $win.Top  = $Pos.Y
} else {
    $win.Left = $wa.Right - $win.Width - 14
    $win.Top  = $wa.Bottom - $win.Height - 14
}

# K�o d? di chuy?n, b?m 1 c�i d? m? Dino to�n m�n h�nh
$script:sx = 0.0
$script:sy = 0.0
$win.Add_MouseLeftButtonDown({
    $script:sx = $win.Left
    $script:sy = $win.Top
    try { $win.DragMove() } catch {}
    $moved = ([Math]::Abs($win.Left - $script:sx) -gt 3) -or ([Math]::Abs($win.Top - $script:sy) -gt 3)
    if ($moved) {
        $Pos.X = [Math]::Round($win.Left)
        $Pos.Y = [Math]::Round($win.Top)
        Save-BubblePos
    } else {
        Open-DinoApp
    }
})

# Menu chu?t ph?i don gi?n
$menu = New-Object System.Windows.Forms.ContextMenuStrip
$miOpen = $menu.Items.Add("M? Dino to�n m�n h�nh")
$miOpen.Add_Click({ Open-DinoApp })
[void]$menu.Items.Add("-")
$miExit = $menu.Items.Add("?n / Tho�t bi?u tu?ng n?i Dino")
$miExit.Add_Click({ $win.Close() })

$win.Add_MouseRightButtonUp({
    $menu.Show([System.Windows.Forms.Cursor]::Position)
})

$win.Add_Closed({
    $mutex.ReleaseMutex()
})

$app = New-Object System.Windows.Application
$app.ShutdownMode = [System.Windows.ShutdownMode]::OnMainWindowClose
$app.Run($win) | Out-Null
