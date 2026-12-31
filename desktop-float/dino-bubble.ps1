# Dino Thư ký — Biểu tượng nổi gọn nhẹ trên màn hình Windows
# Thuần WPF (không VBS, không biên dịch mã Win32) để thân thiện tuyệt đối với trình diệt virus.
# - Bấm vào chú Dino -> mở cửa sổ Dino toàn màn hình (dùng đúng bản Chrome đã đăng nhập).
# - Khi bấm X tắt cửa sổ Dino -> chú Dino nổi vẫn luôn ở đó, bấm lại là mở lại ngay!
# - Giữ chuột trái kéo để di chuyển vị trí · Chuột phải để ẩn/thoát.

$ErrorActionPreference = 'SilentlyContinue'

Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# Ngăn mở trùng nhiều biểu tượng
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

# Tìm Chrome (ưu tiên bản chị đã cài & đăng nhập), dự phòng Edge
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
    # Thử kích hoạt cửa sổ Dino đang mở (nếu có) bằng WScript.Shell AppActivate
    try {
        $ws = New-Object -ComObject WScript.Shell
        if ($ws.AppActivate("Dino - Thư ký")) {
            return
        }
    } catch {}

    # Nếu chưa mở (hoặc vừa bấm X tắt) -> mở lại cửa sổ Dino toàn màn hình ngay!
    if ($ChromeExe) {
        Start-Process -FilePath $ChromeExe -ArgumentList "--app=$DinoUrl","--start-maximized" -WindowStyle Maximized
    } elseif ($EdgeExe) {
        Start-Process -FilePath $EdgeExe -ArgumentList "--app=$DinoUrl","--start-maximized" -WindowStyle Maximized
    } else {
        Start-Process $DinoUrl
    }
}

# Nạp ảnh Dino nền trong suốt vào bộ nhớ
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

# Giao diện biểu tượng Dino tròn nổi không nền (hoặc nền trong suốt có đổ bóng mềm)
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
        ToolTip="Dino Thư ký — Bấm để mở toàn màn hình · Kéo để di chuyển · Chuột phải để đóng">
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

# Phóng nhẹ khi rê chuột qua
$dinoImg.RenderTransformOrigin = New-Object System.Windows.Point(0.5, 0.5)
$scale = New-Object System.Windows.Media.ScaleTransform(1.0, 1.0)
$dinoImg.RenderTransform = $scale
$win.Add_MouseEnter({ $scale.ScaleX = 1.09; $scale.ScaleY = 1.09 })
$win.Add_MouseLeave({ $scale.ScaleX = 1.0;  $scale.ScaleY = 1.0  })

# Vị trí góc dưới phải màn hình
$wa = [System.Windows.SystemParameters]::WorkArea
if ($Pos.X -ge 0 -and $Pos.Y -ge 0 -and $Pos.X -lt $wa.Right -and $Pos.Y -lt $wa.Bottom) {
    $win.Left = $Pos.X
    $win.Top  = $Pos.Y
} else {
    $win.Left = $wa.Right - $win.Width - 14
    $win.Top  = $wa.Bottom - $win.Height - 14
}

# Kéo để di chuyển, bấm 1 cái để mở Dino toàn màn hình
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

# Menu chuột phải đơn giản
$menu = New-Object System.Windows.Forms.ContextMenuStrip
$miOpen = $menu.Items.Add("Mở Dino toàn màn hình")
$miOpen.Add_Click({ Open-DinoApp })
[void]$menu.Items.Add("-")
$miExit = $menu.Items.Add("Ẩn / Thoát biểu tượng nổi Dino")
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
