using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.IO;
using System.Media;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

namespace XiaoweiPixelClock
{
    enum ClockMode
    {
        Clock = 0,
        Timer = 1,
        Alarm = 2
    }

    class PixelTheme
    {
        public string Name;
        public Color Outline;
        public Color ShellMain;
        public Color ShellLight;
        public Color ShellDark;
        public Color ShellBack;
        public Color WaistBand;
        public Color EarInner;
        public Color StarGold;
        public Color ScreenBevel;
        public Color ScreenBg;
        public Color ScreenBgAlert;
        public Color ScreenDigit;
        public Color ScreenSubText;
        public Color ScreenGhost;
        public Color BtnFace;
        public Color BtnHover;
        public Color BtnSide;
        public Color BtnText;
        public Color AccentFace;
        public Color AccentHover;
        public Color AccentSide;
        public Color AccentText;
    }

    struct Vec3
    {
        public float X, Y, Z;
        public Vec3(float x, float y, float z) { X = x; Y = y; Z = z; }
        public static Vec3 operator +(Vec3 a, Vec3 b) { return new Vec3(a.X + b.X, a.Y + b.Y, a.Z + b.Z); }
        public static Vec3 operator -(Vec3 a, Vec3 b) { return new Vec3(a.X - b.X, a.Y - b.Y, a.Z - b.Z); }
        public static Vec3 operator *(Vec3 a, float s) { return new Vec3(a.X * s, a.Y * s, a.Z * s); }
        public static float Dot(Vec3 a, Vec3 b) { return a.X * b.X + a.Y * b.Y + a.Z * b.Z; }
        public static Vec3 Cross(Vec3 a, Vec3 b)
        {
            return new Vec3(
                a.Y * b.Z - a.Z * b.Y,
                a.Z * b.X - a.X * b.Z,
                a.X * b.Y - a.Y * b.X);
        }
        public Vec3 Normalized()
        {
            float len = (float)Math.Sqrt(X * X + Y * Y + Z * Z);
            if (len < 1e-6f) return new Vec3(0, 0, -1);
            return new Vec3(X / len, Y / len, Z / len);
        }
    }

    struct Vert3D
    {
        public Vec3 Pos;
        public float U, V;
        public Vert3D(float x, float y, float z, float u, float v)
        {
            Pos = new Vec3(x, y, z);
            U = u;
            V = v;
        }
    }

    struct ProjVert
    {
        public float SX, SY;
        public float InvZ;
        public float UOverZ, VOverZ;
        public float ViewZ;
    }

    static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [STAThread]
        static void Main(string[] args)
        {
            try { SetProcessDPIAware(); } catch { }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            if (args != null && args.Length >= 2 && args[0] == "--preview")
            {
                using (MainClockForm form = new MainClockForm(true))
                {
                    form.ExportPreviewSheet(args[1]);
                }
                return;
            }

            if (args != null && args.Length >= 2 && args[0] == "--gif")
            {
                using (MainClockForm form = new MainClockForm(true))
                {
                    form.ExportAnimatedGif(args[1]);
                }
                return;
            }

            Application.Run(new MainClockForm(false));
        }
    }

    // Dialog for customizing reminder note
    class PixelNoteDialog : Form
    {
        public string ResultText { get; private set; }
        private TextBox _txt;

        public PixelNoteDialog(string title, string prompt, string initialValue, PixelTheme theme)
        {
            this.Text = title;
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.StartPosition = FormStartPosition.CenterParent;
            this.MaximizeBox = false;
            this.MinimizeBox = false;
            this.ShowInTaskbar = false;
            this.ClientSize = new Size(360, 150);
            this.BackColor = theme.ShellMain;
            this.ForeColor = theme.BtnText;
            this.TopMost = true;

            Font uiFont = new Font("Microsoft YaHei UI", 9.5f, FontStyle.Bold);

            Label lbl = new Label();
            lbl.Text = prompt;
            lbl.Font = uiFont;
            lbl.ForeColor = Color.White;
            lbl.BackColor = Color.Transparent;
            lbl.Location = new Point(16, 16);
            lbl.Size = new Size(328, 24);
            this.Controls.Add(lbl);

            _txt = new TextBox();
            _txt.Text = initialValue ?? "";
            _txt.Font = new Font("Microsoft YaHei UI", 10.5f, FontStyle.Regular);
            _txt.BackColor = theme.ScreenBg;
            _txt.ForeColor = theme.ScreenDigit;
            _txt.BorderStyle = BorderStyle.FixedSingle;
            _txt.Location = new Point(16, 46);
            _txt.Size = new Size(328, 28);
            _txt.MaxLength = 24;
            this.Controls.Add(_txt);

            Button btnOk = new Button();
            btnOk.Text = "确定";
            btnOk.Font = uiFont;
            btnOk.FlatStyle = FlatStyle.Flat;
            btnOk.BackColor = theme.AccentFace;
            btnOk.ForeColor = theme.AccentText;
            btnOk.FlatAppearance.BorderColor = theme.Outline;
            btnOk.Location = new Point(176, 94);
            btnOk.Size = new Size(80, 34);
            btnOk.Click += delegate
            {
                ResultText = _txt.Text.Trim();
                this.DialogResult = DialogResult.OK;
                this.Close();
            };
            this.Controls.Add(btnOk);

            Button btnCancel = new Button();
            btnCancel.Text = "取消";
            btnCancel.Font = uiFont;
            btnCancel.FlatStyle = FlatStyle.Flat;
            btnCancel.BackColor = theme.BtnFace;
            btnCancel.ForeColor = theme.BtnText;
            btnCancel.FlatAppearance.BorderColor = theme.Outline;
            btnCancel.Location = new Point(264, 94);
            btnCancel.Size = new Size(80, 34);
            btnCancel.Click += delegate
            {
                this.DialogResult = DialogResult.Cancel;
                this.Close();
            };
            this.Controls.Add(btnCancel);

            this.AcceptButton = btnOk;
            this.CancelButton = btnCancel;
        }
    }

    // Guaranteed-visible corner pixel toast popup
    class PixelToastForm : Form
    {
        private const int LW = 196;
        private const int LH = 76;
        private const int SCALE = 3;

        private string _title;
        private string _message;
        private PixelTheme _theme;
        private Action _onStop;
        private Action _onSnooze;
        private Timer _animTimer;
        private int _tick;
        private string _hoverId = "";
        private Rectangle _btnStopRect = new Rectangle(10, 50, 114, 18);
        private Rectangle _btnSnoozeRect = new Rectangle(128, 50, 58, 18);
        private Font _cnFont;

        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        private const uint SWP_NOACTIVATE = 0x0010;
        private const uint SWP_SHOWWINDOW = 0x0040;

        protected override bool ShowWithoutActivation { get { return true; } }

        public PixelToastForm(string title, string message, PixelTheme theme, Action onStop, Action onSnooze)
        {
            _title = title;
            _message = message;
            _theme = theme;
            _onStop = onStop;
            _onSnooze = onSnooze;

            this.FormBorderStyle = FormBorderStyle.None;
            this.ShowInTaskbar = false;
            this.StartPosition = FormStartPosition.Manual;
            this.DoubleBuffered = true;
            this.ClientSize = new Size(LW * SCALE, LH * SCALE);

            _cnFont = MainClockForm.Create12PxBitmapFont();
            BuildPixelRegion();

            Rectangle workArea = Screen.PrimaryScreen.WorkingArea;
            int posX = workArea.Right - this.Width - 20;
            int posY = workArea.Bottom - this.Height - 20;
            this.Location = new Point(Math.Max(10, posX), Math.Max(10, posY));

            _animTimer = new Timer();
            _animTimer.Interval = 250;
            _animTimer.Tick += delegate { _tick++; this.Invalidate(); };
            _animTimer.Start();
        }

        public void ShowTopMostNoActivate()
        {
            this.Show();
            SetWindowPos(this.Handle, HWND_TOPMOST, this.Left, this.Top, this.Width, this.Height, SWP_NOACTIVATE | SWP_SHOWWINDOW);
        }

        private void BuildPixelRegion()
        {
            GraphicsPath path = new GraphicsPath();
            for (int y = 0; y < LH; y++)
            {
                int inset = 0;
                if (y == 0 || y == LH - 1) inset = 3;
                else if (y == 1 || y == LH - 2) inset = 2;
                else if (y == 2 || y == LH - 3) inset = 1;
                path.AddRectangle(new Rectangle(inset * SCALE, y * SCALE, (LW - inset * 2) * SCALE, SCALE));
            }
            this.Region = new Region(path);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            using (Bitmap canvas = new Bitmap(LW, LH, PixelFormat.Format32bppArgb))
            {
                canvas.SetResolution(96f, 96f);
                using (Graphics g = Graphics.FromImage(canvas))
                {
                    g.InterpolationMode = InterpolationMode.NearestNeighbor;
                    g.SmoothingMode = SmoothingMode.None;
                    g.PixelOffsetMode = PixelOffsetMode.None;
                    g.TextRenderingHint = TextRenderingHint.SingleBitPerPixelGridFit;

                    bool flash = (_tick % 2 == 0);
                    g.Clear(_theme.Outline);

                    using (Brush bShell = new SolidBrush(_theme.ShellMain))
                        g.FillRectangle(bShell, 2, 2, LW - 4, LH - 4);
                    using (Pen pLight = new Pen(flash ? _theme.StarGold : _theme.ShellLight))
                        g.DrawRectangle(pLight, 2, 2, LW - 5, LH - 5);

                    Rectangle scr = new Rectangle(8, 8, LW - 16, 38);
                    using (Brush bScr = new SolidBrush(flash ? _theme.ScreenBgAlert : _theme.ScreenBg))
                        g.FillRectangle(bScr, scr);
                    using (Pen pScr = new Pen(_theme.Outline))
                        g.DrawRectangle(pScr, scr.X, scr.Y, scr.Width - 1, scr.Height - 1);

                    Region oldClip = g.Clip;
                    g.SetClip(new Rectangle(scr.X + 2, scr.Y + 2, scr.Width - 4, scr.Height - 4));

                    MainClockForm.DrawPixelBellIcon(canvas, 13, 12, flash ? _theme.StarGold : _theme.ScreenDigit);
                    Color titleCol = flash ? _theme.StarGold : _theme.ScreenDigit;
                    MainClockForm.DrawPixelString(g, _title, _cnFont, titleCol, 23, 11);
                    MainClockForm.DrawPixelString(g, _message, _cnFont, _theme.ScreenSubText, 13, 27);

                    g.Clip = oldClip;

                    DrawFlatToastBtn(g, _btnStopRect, "知道了(停止)", true, _hoverId == "stop");
                    DrawFlatToastBtn(g, _btnSnoozeRect, "+5分钟", false, _hoverId == "snooze");
                }

                e.Graphics.InterpolationMode = InterpolationMode.NearestNeighbor;
                e.Graphics.PixelOffsetMode = PixelOffsetMode.Half;
                e.Graphics.DrawImage(canvas, new Rectangle(0, 0, LW * SCALE, LH * SCALE));
            }
        }

        private void DrawFlatToastBtn(Graphics g, Rectangle r, string text, bool accent, bool hover)
        {
            Color face = accent ? (hover ? _theme.AccentHover : _theme.AccentFace) : (hover ? _theme.BtnHover : _theme.BtnFace);
            Color txt = accent ? _theme.AccentText : _theme.BtnText;
            using (Brush bOut = new SolidBrush(_theme.Outline)) g.FillRectangle(bOut, r);
            Rectangle inner = new Rectangle(r.X + 1, r.Y + 1, r.Width - 2, r.Height - 3);
            using (Brush bFace = new SolidBrush(face)) g.FillRectangle(bFace, inner);
            MainClockForm.DrawCenteredPixelString(g, text, _cnFont, txt, inner, 0);
        }

        protected override void OnMouseMove(MouseEventArgs e)
        {
            base.OnMouseMove(e);
            Point lp = new Point(e.X / SCALE, e.Y / SCALE);
            string h = "";
            if (_btnStopRect.Contains(lp)) h = "stop";
            else if (_btnSnoozeRect.Contains(lp)) h = "snooze";
            if (h != _hoverId)
            {
                _hoverId = h;
                this.Cursor = h == "" ? Cursors.Default : Cursors.Hand;
                this.Invalidate();
            }
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            base.OnMouseDown(e);
            Point lp = new Point(e.X / SCALE, e.Y / SCALE);
            if (_btnSnoozeRect.Contains(lp))
            {
                if (_onSnooze != null) _onSnooze();
            }
            else
            {
                if (_onStop != null) _onStop();
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                if (_animTimer != null) _animTimer.Dispose();
                if (_cnFont != null) _cnFont.Dispose();
            }
            base.Dispose(disposing);
        }
    }

    // ==================== 3D PIXEL MODELING & REALTIME SWAY ENGINE ====================
    class MainClockForm : Form
    {
        // Logical low-res 3D pixel framebuffer size (1:1 texel ratio for crisp 12px bitmap Chinese + PicoCAD 3D feel!)
        public const int LW = 360;
        public const int LH = 256;

        // LCD internal texture size
        private const int SCR_W = 196;
        private const int SCR_H = 68;

        private int _scale = 2;
        private bool _previewMode = false;
        private ClockMode _mode = ClockMode.Clock;
        private List<PixelTheme> _themes = new List<PixelTheme>();
        private int _themeIndex = 0;

        // 3D Software Rasterizer Buffers
        private int[] _colorBuf = new int[LW * LH];
        private float[] _zBuf = new float[LW * LH];
        private short[] _partBuf = new short[LW * LH];
        private short[] _hitBuf = new short[LW * LH];
        private byte[] _shadeBuf = new byte[LW * LH];
        private int[] _postBuf = new int[LW * LH];
        private int[] _scaledPremulBuf;

        // LCD Background & Foreground (floating glass depth parallax!) textures
        private Bitmap _lcdBgBmp;
        private Bitmap _lcdFgBmp;
        private int[] _lcdBgPixels = new int[SCR_W * SCR_H];
        private int[] _lcdFgPixels = new int[SCR_W * SCR_H];

        // Reusable button label textures dictionary
        private Dictionary<string, int[]> _labelTexCache = new Dictionary<string, int[]>();

        // 3D Rotation & Sway Animation State
        private double _phase = 0.0;
        private float _curYaw = 0.0f;     // Left-right 3D rotation (radians)
        private float _curPitch = 0.06f;  // Up-down 3D tilt (radians)
        private float _curRoll = 0.0f;    // Ringing shake roll
        private float _bobY = 0.0f;       // Subtle floating/ringing bounce
        private bool _swayEnabled = true;
        private bool _orbitDragging = false;
        private Point _orbitStartMouse;
        private float _manualYawOffset = 0.0f;
        private float _manualPitchOffset = 0.0f;
        private float _dragBaseYaw = 0.0f;
        private float _dragBasePitch = 0.0f;

        // Current 3D camera transform cache (PicoCAD-style long-focal perspective so thick 3D sides & top pop cleanly!)
        private float _cosY, _sinY, _cosP, _sinP, _cosR, _sinR;
        private const float CAM_DIST = 760.0f;
        private const float FOCAL_LEN = 980.0f;

        // Timer state
        private int _timerSetSeconds = 300;
        private int _timerRemainingSeconds = 300;
        private bool _timerRunning = false;
        private DateTime _timerTargetEnd;
        private string _timerNote = "时间到啦，休息一下吧～";

        // Alarm state
        private int _alarmHour = 8;
        private int _alarmMinute = 0;
        private bool _alarmEnabled = false;
        private string _alarmNote = "小唯叫你忙正事啦～";
        private string _lastTriggeredAlarmKey = "";

        // Ringing & audio
        private bool _isRinging = false;
        private string _ringTitle = "";
        private string _ringMessage = "";
        private DateTime _ringStartTime;
        private bool _soundEnabled = true;
        private SoundPlayer _alarmPlayer;
        private MemoryStream _alarmWavStream;
        private SoundPlayer _clickPlayer;
        private MemoryStream _clickWavStream;
        private PixelToastForm _activeToast;

        // Interaction & Hit IDs
        private bool _alwaysOnTop = true;
        private bool _windowDragging = false;
        private Point _dragStartMouse;
        private Point _dragStartForm;
        private short _hoverHitId = 0;
        private short _pressedHitId = 0;
        private Dictionary<short, string> _hitIdNames = new Dictionary<short, string>();
        private Dictionary<short, string> _hitHints = new Dictionary<short, string>();
        private Dictionary<string, short> _nameToHitId = new Dictionary<string, short>();

        private Timer _mainLoop;
        private int _animTick = 0;
        private NotifyIcon _trayIcon;
        private ContextMenuStrip _trayMenu;
        private Icon _appIcon;
        private Font _cnPixelFont;

        // Win32 Layered Window DIB handles (zero per-frame GDI handle churn!)
        private IntPtr _memDc = IntPtr.Zero;
        private IntPtr _dibHandle = IntPtr.Zero;
        private IntPtr _oldBmp = IntPtr.Zero;
        private IntPtr _dibBits = IntPtr.Zero;
        private int _dibW = 0;
        private int _dibH = 0;

        private static readonly int[,] Bayer2x2 = new int[2, 2] { { 0, 2 }, { 3, 1 } };
        private static readonly Dictionary<char, string[]> Font3x5 = BuildFont3x5();

        #region Win32 Layered Window Interop
        [StructLayout(LayoutKind.Sequential)]
        private struct POINT { public int x, y; public POINT(int x, int y) { this.x = x; this.y = y; } }
        [StructLayout(LayoutKind.Sequential)]
        private struct SIZE { public int cx, cy; public SIZE(int cx, int cy) { this.cx = cx; this.cy = cy; } }
        [StructLayout(LayoutKind.Sequential, Pack = 1)]
        private struct BLENDFUNCTION
        {
            public byte BlendOp;
            public byte BlendFlags;
            public byte SourceConstantAlpha;
            public byte AlphaFormat;
        }
        [StructLayout(LayoutKind.Sequential)]
        private struct BITMAPINFOHEADER
        {
            public uint biSize;
            public int biWidth;
            public int biHeight;
            public ushort biPlanes;
            public ushort biBitCount;
            public uint biCompression;
            public uint biSizeImage;
            public int biXPelsPerMeter;
            public int biYPelsPerMeter;
            public uint biClrUsed;
            public uint biClrImportant;
        }
        [StructLayout(LayoutKind.Sequential)]
        private struct BITMAPINFO
        {
            public BITMAPINFOHEADER bmiHeader;
            public uint bmiColors;
        }

        [DllImport("user32.dll", ExactSpelling = true, SetLastError = true)]
        private static extern bool UpdateLayeredWindow(IntPtr hwnd, IntPtr hdcDst, ref POINT pptDst, ref SIZE psize, IntPtr hdcSrc, ref POINT pptSrc, int crKey, ref BLENDFUNCTION pblend, int dwFlags);
        [DllImport("user32.dll", ExactSpelling = true)]
        private static extern IntPtr GetDC(IntPtr hWnd);
        [DllImport("user32.dll", ExactSpelling = true)]
        private static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);
        [DllImport("gdi32.dll", ExactSpelling = true)]
        private static extern IntPtr CreateCompatibleDC(IntPtr hDC);
        [DllImport("gdi32.dll", ExactSpelling = true)]
        private static extern bool DeleteDC(IntPtr hdc);
        [DllImport("gdi32.dll", ExactSpelling = true)]
        private static extern IntPtr SelectObject(IntPtr hDC, IntPtr hObject);
        [DllImport("gdi32.dll", ExactSpelling = true)]
        private static extern bool DeleteObject(IntPtr hObject);
        [DllImport("gdi32.dll", ExactSpelling = true)]
        private static extern IntPtr CreateDIBSection(IntPtr hdc, ref BITMAPINFO pbmi, uint iUsage, out IntPtr ppvBits, IntPtr hSection, uint dwOffset);

        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams cp = base.CreateParams;
                if (!_previewMode)
                {
                    cp.ExStyle |= 0x00080000; // WS_EX_LAYERED
                }
                return cp;
            }
        }
        #endregion

        public static Font Create12PxBitmapFont()
        {
            try { return new Font("NSimSun", 12f, FontStyle.Regular, GraphicsUnit.Pixel); }
            catch { return new Font("SimSun", 12f, FontStyle.Regular, GraphicsUnit.Pixel); }
        }

        public MainClockForm(bool previewMode)
        {
            _previewMode = previewMode;
            InitThemes();
            RegisterHitIds();
            LoadConfig();

            this.Text = "小唯3D像素闹钟";
            this.FormBorderStyle = FormBorderStyle.None;
            this.StartPosition = FormStartPosition.Manual;
            this.TopMost = _alwaysOnTop;

            _cnPixelFont = Create12PxBitmapFont();
            _lcdBgBmp = new Bitmap(SCR_W, SCR_H, PixelFormat.Format32bppArgb);
            _lcdBgBmp.SetResolution(96f, 96f);
            _lcdFgBmp = new Bitmap(SCR_W, SCR_H, PixelFormat.Format32bppArgb);
            _lcdFgBmp.SetResolution(96f, 96f);

            _appIcon = BuildRuntimePixelIcon();
            this.Icon = _appIcon;

            InitAudio();
            ApplyScaleSize();
            PositionInitialWindow();

            if (!_previewMode)
            {
                InitTrayIcon();
                _mainLoop = new Timer();
                _mainLoop.Interval = 33; // ~30 FPS silky smooth 3D pixel sway!
                _mainLoop.Tick += OnMainLoopTick;
                _mainLoop.Start();
            }
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            if (!_previewMode)
            {
                RenderAndPresentLayeredFrame();
            }
        }

        private PixelTheme Theme { get { return _themes[_themeIndex % _themes.Count]; } }

        private void RegisterHit(short id, string key, string hint)
        {
            _hitIdNames[id] = key;
            _hitHints[id] = hint;
            _nameToHitId[key] = id;
        }

        private void RegisterHitIds()
        {
            RegisterHit(1, "body", "");
            RegisterHit(2, "top_bar", "拍一拍顶部大按键：切换配色皮肤 / 停止响铃");

            RegisterHit(10, "util_theme", "切换 3D 像素配色皮肤 (4款)");
            RegisterHit(11, "util_sound", "开启 / 静音 8-bit 电子铃声");
            RegisterHit(12, "util_pin", "桌面置顶开关");
            RegisterHit(13, "util_sway", "开启 / 暂停 3D 左右微晃 (右键拖拽也可转角度)");
            RegisterHit(14, "util_scale", "切换窗口大小 (2X / 3X)");
            RegisterHit(15, "util_hide", "最小化到右下角托盘 (后台继续计时)");
            RegisterHit(16, "util_close", "退出小唯像素闹钟");

            RegisterHit(20, "tab_clock", "实时电子时钟模式");
            RegisterHit(21, "tab_timer", "倒计时器模式 (屏幕数字支持鼠标滚轮调节)");
            RegisterHit(22, "tab_alarm", "定点闹钟模式 (屏幕数字支持鼠标滚轮调节)");

            RegisterHit(30, "scr_left", "滚动滚轮调节 [小时]");
            RegisterHit(31, "scr_mid", "滚动滚轮调节 [分钟]");
            RegisterHit(32, "scr_right", "滚动滚轮调节 [秒数]");
            RegisterHit(33, "scr_note", "点击修改到时间弹出的通知提醒文字");

            RegisterHit(40, "c_pomo25", "一键开启 25 分钟番茄专注倒计时");
            RegisterHit(41, "c_rest5", "一键开启 5 分钟小憩倒计时");
            RegisterHit(42, "c_go_alarm", "前往设定每日定点闹钟");

            RegisterHit(50, "t_add1", "+1 分钟 (右键点击 -1 分钟)");
            RegisterHit(51, "t_add5", "+5 分钟 (右键点击 -5 分钟)");
            RegisterHit(52, "t_add10", "+10 分钟 (右键点击 -10 分钟)");
            RegisterHit(53, "t_add25", "+25 分钟番茄钟");
            RegisterHit(54, "t_toggle", "开始 / 暂停倒计时 (空格键)");
            RegisterHit(55, "t_reset", "清零重置计时器");

            RegisterHit(60, "a_add1h", "+1 小时 (右键点击 -1 小时)");
            RegisterHit(61, "a_add10m", "+10 分钟 (右键点击 -10 分钟)");
            RegisterHit(62, "a_add1m", "+1 分钟 (右键点击 -1 分钟)");
            RegisterHit(63, "a_preset8", "一键设为 08:00 早晨闹钟");
            RegisterHit(64, "a_toggle", "开启 / 关闭定点闹钟");

            RegisterHit(70, "ring_stop", "知道了 · 停止响铃并关闭提醒");
            RegisterHit(71, "ring_snooze", "贪睡 5 分钟后再提醒我");
        }

        private void InitThemes()
        {
            // 1. 小唯星夜 (Xiaowei Starlight 3D)
            _themes.Add(new PixelTheme
            {
                Name = "小唯星夜",
                Outline = Color.FromArgb(22, 17, 42),
                ShellMain = Color.FromArgb(104, 88, 192),
                ShellLight = Color.FromArgb(148, 134, 232),
                ShellDark = Color.FromArgb(68, 55, 138),
                ShellBack = Color.FromArgb(54, 43, 114),
                WaistBand = Color.FromArgb(236, 106, 174),
                EarInner = Color.FromArgb(244, 114, 182),
                StarGold = Color.FromArgb(251, 191, 36),
                ScreenBevel = Color.FromArgb(44, 36, 92),
                ScreenBg = Color.FromArgb(18, 16, 38),
                ScreenBgAlert = Color.FromArgb(78, 28, 76),
                ScreenDigit = Color.FromArgb(125, 249, 214),
                ScreenSubText = Color.FromArgb(196, 181, 253),
                ScreenGhost = Color.FromArgb(35, 33, 68),
                BtnFace = Color.FromArgb(78, 66, 152),
                BtnHover = Color.FromArgb(98, 84, 180),
                BtnSide = Color.FromArgb(48, 39, 102),
                BtnText = Color.FromArgb(240, 236, 255),
                AccentFace = Color.FromArgb(232, 92, 164),
                AccentHover = Color.FromArgb(246, 114, 182),
                AccentSide = Color.FromArgb(156, 46, 104),
                AccentText = Color.FromArgb(255, 255, 255)
            });

            // 2. 复古掌机 (Retro DMG 3D)
            _themes.Add(new PixelTheme
            {
                Name = "复古掌机",
                Outline = Color.FromArgb(36, 36, 32),
                ShellMain = Color.FromArgb(204, 200, 186),
                ShellLight = Color.FromArgb(234, 232, 220),
                ShellDark = Color.FromArgb(152, 148, 136),
                ShellBack = Color.FromArgb(132, 128, 118),
                WaistBand = Color.FromArgb(154, 38, 86),
                EarInner = Color.FromArgb(176, 62, 106),
                StarGold = Color.FromArgb(176, 62, 106),
                ScreenBevel = Color.FromArgb(104, 106, 94),
                ScreenBg = Color.FromArgb(139, 172, 15),
                ScreenBgAlert = Color.FromArgb(175, 204, 38),
                ScreenDigit = Color.FromArgb(15, 56, 15),
                ScreenSubText = Color.FromArgb(32, 78, 24),
                ScreenGhost = Color.FromArgb(124, 156, 14),
                BtnFace = Color.FromArgb(170, 168, 158),
                BtnHover = Color.FromArgb(188, 186, 176),
                BtnSide = Color.FromArgb(112, 110, 102),
                BtnText = Color.FromArgb(28, 28, 24),
                AccentFace = Color.FromArgb(158, 42, 90),
                AccentHover = Color.FromArgb(180, 56, 106),
                AccentSide = Color.FromArgb(102, 20, 54),
                AccentText = Color.FromArgb(250, 248, 242)
            });

            // 3. 赛博琥珀 (Cyber Amber 3D)
            _themes.Add(new PixelTheme
            {
                Name = "赛博琥珀",
                Outline = Color.FromArgb(12, 12, 16),
                ShellMain = Color.FromArgb(56, 60, 70),
                ShellLight = Color.FromArgb(88, 94, 108),
                ShellDark = Color.FromArgb(36, 38, 46),
                ShellBack = Color.FromArgb(28, 30, 36),
                WaistBand = Color.FromArgb(234, 136, 16),
                EarInner = Color.FromArgb(245, 158, 11),
                StarGold = Color.FromArgb(251, 191, 36),
                ScreenBevel = Color.FromArgb(28, 30, 36),
                ScreenBg = Color.FromArgb(16, 14, 12),
                ScreenBgAlert = Color.FromArgb(72, 34, 10),
                ScreenDigit = Color.FromArgb(255, 178, 36),
                ScreenSubText = Color.FromArgb(217, 138, 42),
                ScreenGhost = Color.FromArgb(44, 32, 18),
                BtnFace = Color.FromArgb(68, 72, 84),
                BtnHover = Color.FromArgb(86, 90, 104),
                BtnSide = Color.FromArgb(34, 36, 44),
                BtnText = Color.FromArgb(234, 236, 242),
                AccentFace = Color.FromArgb(224, 124, 12),
                AccentHover = Color.FromArgb(242, 144, 24),
                AccentSide = Color.FromArgb(138, 72, 6),
                AccentText = Color.FromArgb(255, 252, 240)
            });

            // 4. 樱花奶糖 (Sakura Candy 3D)
            _themes.Add(new PixelTheme
            {
                Name = "樱花奶糖",
                Outline = Color.FromArgb(78, 36, 60),
                ShellMain = Color.FromArgb(248, 186, 212),
                ShellLight = Color.FromArgb(255, 222, 236),
                ShellDark = Color.FromArgb(214, 138, 172),
                ShellBack = Color.FromArgb(192, 116, 152),
                WaistBand = Color.FromArgb(253, 224, 112),
                EarInner = Color.FromArgb(255, 236, 153),
                StarGold = Color.FromArgb(245, 158, 11),
                ScreenBevel = Color.FromArgb(168, 96, 132),
                ScreenBg = Color.FromArgb(52, 26, 48),
                ScreenBgAlert = Color.FromArgb(108, 38, 78),
                ScreenDigit = Color.FromArgb(255, 182, 218),
                ScreenSubText = Color.FromArgb(253, 224, 138),
                ScreenGhost = Color.FromArgb(84, 48, 78),
                BtnFace = Color.FromArgb(234, 154, 188),
                BtnHover = Color.FromArgb(246, 174, 204),
                BtnSide = Color.FromArgb(176, 98, 134),
                BtnText = Color.FromArgb(74, 30, 54),
                AccentFace = Color.FromArgb(222, 78, 138),
                AccentHover = Color.FromArgb(238, 98, 156),
                AccentSide = Color.FromArgb(152, 38, 88),
                AccentText = Color.FromArgb(255, 255, 255)
            });
        }

        private void ApplyScaleSize()
        {
            int w = LW * _scale;
            int h = LH * _scale;
            this.ClientSize = new Size(w, h);
            _scaledPremulBuf = new int[w * h];
            if (!_previewMode)
            {
                EnsureDibSection(w, h);
            }
        }

        private void EnsureDibSection(int w, int h)
        {
            if (_dibHandle != IntPtr.Zero && _dibW == w && _dibH == h) return;
            ReleaseDibSection();

            IntPtr screenDc = GetDC(IntPtr.Zero);
            _memDc = CreateCompatibleDC(screenDc);

            BITMAPINFO bmi = new BITMAPINFO();
            bmi.bmiHeader.biSize = (uint)Marshal.SizeOf(typeof(BITMAPINFOHEADER));
            bmi.bmiHeader.biWidth = w;
            bmi.bmiHeader.biHeight = -h; // Top-down DIB!
            bmi.bmiHeader.biPlanes = 1;
            bmi.bmiHeader.biBitCount = 32;
            bmi.bmiHeader.biCompression = 0; // BI_RGB

            _dibHandle = CreateDIBSection(_memDc, ref bmi, 0, out _dibBits, IntPtr.Zero, 0);
            _oldBmp = SelectObject(_memDc, _dibHandle);
            _dibW = w;
            _dibH = h;

            ReleaseDC(IntPtr.Zero, screenDc);
        }

        private void ReleaseDibSection()
        {
            if (_memDc != IntPtr.Zero)
            {
                if (_oldBmp != IntPtr.Zero)
                {
                    SelectObject(_memDc, _oldBmp);
                    _oldBmp = IntPtr.Zero;
                }
                if (_dibHandle != IntPtr.Zero)
                {
                    DeleteObject(_dibHandle);
                    _dibHandle = IntPtr.Zero;
                }
                DeleteDC(_memDc);
                _memDc = IntPtr.Zero;
            }
            _dibBits = IntPtr.Zero;
        }

        private void PositionInitialWindow()
        {
            Rectangle wa = Screen.PrimaryScreen.WorkingArea;
            int x = wa.Right - this.Width - 28;
            int y = wa.Top + 36;
            this.Location = new Point(Math.Max(10, x), Math.Max(10, y));
        }

        // ==================== MAIN LOOP & ALERTS ====================

        private void OnMainLoopTick(object sender, EventArgs e)
        {
            _animTick++;
            DateTime now = DateTime.Now;

            // 1. Update 3D breathing sway & mouse parallax!
            if (_swayEnabled && !_orbitDragging)
            {
                _phase += 0.058;
            }

            // Smooth spring return of manual drag offset when sway is active and not dragging
            if (!_orbitDragging && _swayEnabled)
            {
                _manualYawOffset *= 0.94f;
                _manualPitchOffset *= 0.94f;
            }

            float targetYaw = _manualYawOffset;
            float targetPitch = 0.16f + _manualPitchOffset;
            float targetRoll = 0.0f;

            if (_swayEnabled)
            {
                // Gentle left-right 3D rotation (~ ±14 degrees) revealing thick 3D left/right sides & waist band!
                targetYaw += (float)(Math.Sin(_phase) * 0.245);
                targetPitch += (float)(Math.Cos(_phase * 0.65) * 0.055);
                _bobY = (float)(Math.Sin(_phase * 1.3) * 1.4);
            }
            else
            {
                _bobY = 0f;
            }

            // Subtle interactive mouse look parallax when cursor is near window
            if (!this.IsDisposed && this.Visible && !_orbitDragging && !_windowDragging)
            {
                Point mp = this.PointToClient(Cursor.Position);
                if (mp.X >= -60 && mp.X <= this.Width + 60 && mp.Y >= -60 && mp.Y <= this.Height + 60)
                {
                    float nx = ((mp.X / (float)this.Width) - 0.5f) * 2.0f;
                    float ny = ((mp.Y / (float)this.Height) - 0.5f) * 2.0f;
                    nx = Math.Max(-1.2f, Math.Min(1.2f, nx));
                    ny = Math.Max(-1.2f, Math.Min(1.2f, ny));
                    targetYaw += nx * 0.11f;
                    targetPitch -= ny * 0.07f;
                }
            }

            // Excited 3D ringing shake!
            if (_isRinging)
            {
                targetRoll = (float)(Math.Sin(_animTick * 1.4) * 0.075);
                _bobY = -Math.Abs((float)Math.Sin(_animTick * 0.9) * 3.5f);
            }

            targetYaw = Math.Max(-0.62f, Math.Min(0.62f, targetYaw));
            targetPitch = Math.Max(-0.38f, Math.Min(0.42f, targetPitch));

            _curYaw += (targetYaw - _curYaw) * 0.22f;
            _curPitch += (targetPitch - _curPitch) * 0.22f;
            _curRoll += (targetRoll - _curRoll) * 0.35f;

            // 2. Countdown timer logic
            if (_timerRunning)
            {
                double diff = (_timerTargetEnd - now).TotalSeconds;
                if (diff <= 0)
                {
                    _timerRemainingSeconds = 0;
                    _timerRunning = false;
                    TriggerAlert("计时结束啦！", string.IsNullOrEmpty(_timerNote) ? "设定的倒计时已经到时间咯～" : _timerNote);
                }
                else
                {
                    _timerRemainingSeconds = (int)Math.Ceiling(diff);
                }
            }

            // 3. Daily alarm check
            if (_alarmEnabled && !_isRinging)
            {
                if (now.Hour == _alarmHour && now.Minute == _alarmMinute && now.Second <= 2)
                {
                    string key = now.ToString("yyyy-MM-dd HH:mm");
                    if (_lastTriggeredAlarmKey != key)
                    {
                        _lastTriggeredAlarmKey = key;
                        string timeStr = string.Format("{0:D2}:{1:D2}", _alarmHour, _alarmMinute);
                        TriggerAlert(timeStr + " 闹钟响啦！", string.IsNullOrEmpty(_alarmNote) ? "小唯叫你忙正事啦～" : _alarmNote);
                    }
                }
            }

            if (_isRinging && (now - _ringStartTime).TotalSeconds > 60)
            {
                StopAudioOnly();
            }

            if (_trayIcon != null && (_animTick % 10 == 0))
            {
                string tip = "小唯3D像素闹钟";
                if (_timerRunning)
                    tip = string.Format("小唯3D像素闹钟 · 剩余 {0}", FormatHMS(_timerRemainingSeconds));
                else if (_alarmEnabled)
                    tip = string.Format("小唯3D像素闹钟 · 闹钟 {0:D2}:{1:D2}", _alarmHour, _alarmMinute);
                if (tip.Length > 60) tip = tip.Substring(0, 60);
                if (_trayIcon.Text != tip) _trayIcon.Text = tip;
            }

            if (this.Visible)
            {
                RenderAndPresentLayeredFrame();
            }
        }

        private void RenderAndPresentLayeredFrame()
        {
            if (_dibHandle == IntPtr.Zero || !this.IsHandleCreated) return;

            Render3DLogicalFrame();

            int w = LW * _scale;
            int h = LH * _scale;
            if (_scaledPremulBuf == null || _scaledPremulBuf.Length != w * h)
                _scaledPremulBuf = new int[w * h];

            // Nearest-neighbor integer pixel scaling + premultiplied alpha conversion for UpdateLayeredWindow
            for (int ly = 0; ly < LH; ly++)
            {
                int srcRow = ly * LW;
                int firstDstRow = (ly * _scale) * w;
                for (int lx = 0; lx < LW; lx++)
                {
                    uint argb = (uint)_postBuf[srcRow + lx];
                    uint a = (argb >> 24) & 0xFF;
                    int premul = 0;
                    if (a == 255)
                    {
                        premul = (int)argb;
                    }
                    else if (a > 0)
                    {
                        uint r = (((argb >> 16) & 0xFF) * a) / 255;
                        uint g = (((argb >> 8) & 0xFF) * a) / 255;
                        uint b = ((argb & 0xFF) * a) / 255;
                        premul = (int)((a << 24) | (r << 16) | (g << 8) | b);
                    }

                    int dstX = lx * _scale;
                    for (int sx = 0; sx < _scale; sx++)
                    {
                        _scaledPremulBuf[firstDstRow + dstX + sx] = premul;
                    }
                }

                // Duplicate scanline (_scale - 1) times cleanly
                for (int sy = 1; sy < _scale; sy++)
                {
                    Array.Copy(_scaledPremulBuf, firstDstRow, _scaledPremulBuf, firstDstRow + sy * w, w);
                }
            }

            Marshal.Copy(_scaledPremulBuf, 0, _dibBits, _scaledPremulBuf.Length);

            IntPtr screenDc = GetDC(IntPtr.Zero);
            try
            {
                POINT dstPt = new POINT(this.Left, this.Top);
                SIZE winSz = new SIZE(w, h);
                POINT srcPt = new POINT(0, 0);
                BLENDFUNCTION blend = new BLENDFUNCTION();
                blend.BlendOp = 0; // AC_SRC_OVER
                blend.BlendFlags = 0;
                blend.SourceConstantAlpha = 255;
                blend.AlphaFormat = 1; // AC_SRC_ALPHA

                UpdateLayeredWindow(this.Handle, screenDc, ref dstPt, ref winSz, _memDc, ref srcPt, 0, ref blend, 2);
            }
            finally
            {
                ReleaseDC(IntPtr.Zero, screenDc);
            }
        }

        // ==================== TRUE 3D VOXEL / LOW-POLY PIXEL RASTERIZER ====================

        private void SetupCameraMatrix(float yaw, float pitch, float roll)
        {
            _cosY = (float)Math.Cos(yaw); _sinY = (float)Math.Sin(yaw);
            _cosP = (float)Math.Cos(pitch); _sinP = (float)Math.Sin(pitch);
            _cosR = (float)Math.Cos(roll); _sinR = (float)Math.Sin(roll);
        }

        private Vec3 TransformToView(Vec3 p)
        {
            // 1. Roll (Z)
            float x1 = p.X * _cosR - p.Y * _sinR;
            float y1 = p.X * _sinR + p.Y * _cosR;
            float z1 = p.Z;

            // 2. Yaw (Y - left/right 3D rotation!)
            float x2 = x1 * _cosY + z1 * _sinY;
            float y2 = y1;
            float z2 = -x1 * _sinY + z1 * _cosY;

            // 3. Pitch (X - top/front tilt!)
            float x3 = x2;
            float y3 = y2 * _cosP - z2 * _sinP;
            float z3 = y2 * _sinP + z2 * _cosP;

            return new Vec3(x3, y3 + _bobY + 4.0f, z3 + CAM_DIST);
        }

        private Vec3 RotateNormal(Vec3 n)
        {
            float x1 = n.X * _cosR - n.Y * _sinR;
            float y1 = n.X * _sinR + n.Y * _cosR;
            float z1 = n.Z;

            float x2 = x1 * _cosY + z1 * _sinY;
            float y2 = y1;
            float z2 = -x1 * _sinY + z1 * _cosY;

            float x3 = x2;
            float y3 = y2 * _cosP - z2 * _sinP;
            float z3 = y2 * _sinP + z2 * _cosP;

            return new Vec3(x3, y3, z3).Normalized();
        }

        private ProjVert ProjectVertex(Vert3D v)
        {
            Vec3 vp = TransformToView(v.Pos);
            float z = Math.Max(40.0f, vp.Z);
            float invZ = 1.0f / z;
            ProjVert pv;
            pv.ViewZ = z;
            pv.InvZ = invZ;
            pv.SX = (LW * 0.5f) + (vp.X * FOCAL_LEN * invZ);
            pv.SY = (LH * 0.5f) + (vp.Y * FOCAL_LEN * invZ);
            pv.UOverZ = v.U * invZ;
            pv.VOverZ = v.V * invZ;
            return pv;
        }

        private void Render3DLogicalFrame()
        {
            PixelTheme th = Theme;

            // 1. Clear buffers
            for (int i = 0; i < LW * LH; i++)
            {
                _colorBuf[i] = 0;
                _zBuf[i] = 1e9f;
                _partBuf[i] = 0;
                _hitBuf[i] = 0;
                _shadeBuf[i] = 0;
            }

            SetupCameraMatrix(_curYaw, _curPitch, _curRoll);

            // 2. Render dynamic 2D pixel textures for LCD background & floating glowing digits/cat
            UpdateLcdTextures(th);

            // 3. Draw Pixel Dithered Drop Shadow on Desktop under the 3D clock!
            DrawDesktopDropShadow();

            // ==================== BUILD & RASTERIZE THE 3D PIXEL CLOCK MODEL ====================
            // Chunky retro 3D tabletop proportions: X=[-94..94], Y=[-51..55], Z=[-26..+38] (64 units thick!)

            // A. Chunky Rear Shell (Z: +6 .. +38)
            Draw3DBox(-91, -48, 6, 91, 52, 38, th.ShellBack, 10, 1);

            // B. Wide Colorful 3D Waistband Accent Ring (Z: -4 .. +6) - super visible on top & sides when swaying!
            Draw3DBox(-93.0f, -50.0f, -4, 93.0f, 54.0f, 6, th.WaistBand, 11, 1);

            // C. Thick Front Main Shell built around the Recessed 3D LCD Bay! (Z: -26 .. -4)
            // Top beam (Y: -51 .. -18)
            Draw3DBox(-94, -51, -26, 94, -18, -4, th.ShellMain, 12, 1);
            // Bottom beam (Y: +26 .. +55)
            Draw3DBox(-94, 26, -26, 94, 55, -4, th.ShellMain, 12, 1);
            // Left pillar (X: -94 .. -82, Y: -18 .. +26)
            Draw3DBox(-94, -18, -26, -82, 26, -4, th.ShellMain, 12, 1);
            // Right pillar (X: +82 .. +94, Y: -18 .. +26)
            Draw3DBox(82, -18, -26, 94, 26, -4, th.ShellMain, 12, 1);
            // Solid backing wall behind LCD (Z: -17 .. -4)
            Draw3DBox(-82, -18, -17, 82, 26, -4, th.ShellMain, 13, 1);

            // D. Chunky 3D Side Speaker Ribs / Grips on Left & Right 3D Sides!
            for (int groove = 0; groove < 4; groove++)
            {
                float gy = -14 + groove * 10;
                Draw3DBox(-95.6f, gy, -20, -94.0f, gy + 5, 18, th.ShellDark, (short)(14 + groove), 1);
                Draw3DBox(94.0f, gy, -20, 95.6f, gy + 5, 18, th.ShellDark, (short)(18 + groove), 1);
            }

            // E. Four Thick 3D Pixel Feet (Front-Left, Front-Right, Rear-Left, Rear-Right!)
            Draw3DBox(-72, 55, -21, -44, 62, -5, th.StarGold, 22, 1);
            Draw3DBox(44, 55, -21, 72, 62, -5, th.StarGold, 23, 1);
            Draw3DBox(-72, 55, 14, -44, 62, 32, th.ShellDark, 24, 1);
            Draw3DBox(44, 55, 14, 72, 62, 32, th.ShellDark, 25, 1);

            // F. Two Thick 3D Triangular Prism Cat Ears on Top! (Z: -20 .. +12, 32 units thick!)
            Draw3DCatEar(-58, -51, -75, 21, -20, 12, th);
            Draw3DCatEar(58, -51, -75, 21, -20, 12, th);

            // G. Classic Top Mechanical Snooze / Theme Bar between the Cat Ears!
            float topBarPress = (_pressedHitId == 2) ? 2.5f : 0f;
            Color topBarCol = (_hoverHitId == 2) ? th.AccentHover : th.AccentFace;
            Draw3DKeycap(-26, -59 + topBarPress, -16, 26, -51, 10, 2.2f, topBarCol, 28, 2, null, 0, 0);

            // H. Deeply Recessed 3D LCD Bevel Walls (Z: -26 sloping inward to Z: -17.5!)
            // Top inner bevel (facing downward)
            DrawSolidQuad(
                new Vec3(-82, -18, -26), new Vec3(82, -18, -26),
                new Vec3(79, -15.5f, -17.5f), new Vec3(-79, -15.5f, -17.5f),
                Darken(th.ScreenBevel, 0.65f), 30, 1);
            // Bottom inner bevel (catches top light!)
            DrawSolidQuad(
                new Vec3(-79, 23.5f, -17.5f), new Vec3(79, 23.5f, -17.5f),
                new Vec3(82, 26, -26), new Vec3(-82, 26, -26),
                Brighten(th.ScreenBevel, 1.25f), 31, 1);
            // Left inner bevel (revealed when swaying right!)
            DrawSolidQuad(
                new Vec3(-82, -18, -26), new Vec3(-79, -15.5f, -17.5f),
                new Vec3(-79, 23.5f, -17.5f), new Vec3(-82, 26, -26),
                th.ScreenBevel, 32, 1);
            // Right inner bevel (revealed when swaying left!)
            DrawSolidQuad(
                new Vec3(79, -15.5f, -17.5f), new Vec3(82, -18, -26),
                new Vec3(82, 26, -26), new Vec3(79, 23.5f, -17.5f),
                th.ScreenBevel, 33, 1);

            // I. Recessed 3D LCD Backplane (Z = -17.6) + Floating Glass Digit Layer (Z = -20.4) -> True 2-Layer Depth Parallax!
            DrawTexturedQuad(
                new Vert3D(-79, -15.5f, -17.6f, 0, 0),
                new Vert3D(79, -15.5f, -17.6f, SCR_W, 0),
                new Vert3D(79, 23.5f, -17.6f, SCR_W, SCR_H),
                new Vert3D(-79, 23.5f, -17.6f, 0, SCR_H),
                _lcdBgPixels, SCR_W, SCR_H, false, 35, 0);

            // Interactive invisible/transparent pick zones on the 3D LCD glass plane (Z = -20.4)
            DrawTexturedQuad(
                new Vert3D(-79, -15.5f, -20.4f, 0, 0),
                new Vert3D(79, -15.5f, -20.4f, SCR_W, 0),
                new Vert3D(79, 23.5f, -20.4f, SCR_W, SCR_H),
                new Vert3D(-79, 23.5f, -20.4f, 0, SCR_H),
                _lcdFgPixels, SCR_W, SCR_H, true, 35, 0);

            // Stamp LCD interactive pick regions (hours / mins / secs / note) onto _hitBuf in 3D space!
            Stamp3DPickQuad(-76, -8, 13, -32, -20.5f, 30);  // Hours wheel zone
            Stamp3DPickQuad(-31, -8, 13, 12, -20.5f, 31);   // Minutes wheel zone
            Stamp3DPickQuad(13, -8, 13, 56, -20.5f, 32);    // Seconds wheel zone
            Stamp3DPickQuad(-76, 14, 23, 76, -20.5f, (_mode == ClockMode.Clock) ? (short)1 : (short)33); // Note click zone

            // J. Top-Front Brand Badge + 7 Protruding Mini 3D Utility Keycaps (Y: -47 .. -38, protruding to Z = -28.8)
            DrawFrontBrandPlate(th);
            Paint3DUtilityButtons(th);

            // K. 3 Protruding 3D Mode Piano Tabs above LCD (Y: -34 .. -21, protruding to Z = -29.5!)
            Paint3DModeTabs(th);

            // L. Bottom Row of Thick Protruding 3D Mechanical Keycaps (Y: +30 .. +49, protruding to Z = -30.5!)
            Paint3DBottomKeycaps(th);

            // 4. Post-process 1px Pixel Art Silhouette Outlines & 3D Crease Highlights!
            ApplyPixelArtOutlinePass(th);
        }

        private void DrawFrontBrandPlate(PixelTheme th)
        {
            // Small raised 3D star badge & "XIAOWEI 3D" plate on top-left front bezel
            int tw = 76, thH = 10;
            string cacheKey = "brand_" + _themeIndex;
            int[] tex;
            if (!_labelTexCache.TryGetValue(cacheKey, out tex))
            {
                using (Bitmap b = new Bitmap(tw, thH, PixelFormat.Format32bppArgb))
                {
                    DrawFourPointStar(b, 4, 5, th.StarGold);
                    DrawBitmapText3x5(b, "XIAOWEI 3D", 11, 3, th.ShellLight);
                    tex = ExtractPixels(b);
                }
                _labelTexCache[cacheKey] = tex;
            }
            DrawTexturedQuad(
                new Vert3D(-82, -47, -26.3f, 0, 0),
                new Vert3D(-6, -47, -26.3f, tw, 0),
                new Vert3D(-6, -37, -26.3f, tw, thH),
                new Vert3D(-82, -37, -26.3f, 0, thH),
                tex, tw, thH, true, 12, 1);
        }

        private void Paint3DUtilityButtons(PixelTheme th)
        {
            // 7 cute protruding 3D mini square keys on top-right bezel: X from 0 to 82
            short[] ids = new short[] { 10, 11, 12, 13, 14, 15, 16 };
            string[] icons = new string[]
            {
                "theme",
                _soundEnabled ? "snd1" : "snd0",
                "pin",
                _swayEnabled ? "3d1" : "3d0",
                _scale + "X",
                "hide",
                "close"
            };
            bool[] actives = new bool[] { false, !_soundEnabled, _alwaysOnTop, _swayEnabled, false, false, false };

            float startX = -1.0f;
            float step = 12.0f;
            for (int i = 0; i < 7; i++)
            {
                short hid = ids[i];
                float x0 = startX + i * step;
                float x1 = x0 + 10.2f;
                bool hover = (_hoverHitId == hid);
                bool press = (_pressedHitId == hid);
                float zFront = press ? -27.0f : -28.8f;
                Color face = actives[i] ? (hover ? th.AccentHover : th.AccentFace) : (hover ? th.BtnHover : th.BtnFace);
                Color fg = actives[i] ? th.AccentText : th.BtnText;

                int tw = 12, thH = 10;
                int[] iconTex = GetMiniIconTex(icons[i], fg, th);
                Draw3DKeycap(x0, -47.5f, zFront, x1, -38.0f, -26.0f, 0.7f, face, (short)(40 + i), hid, iconTex, tw, thH);
            }
        }

        private void Paint3DModeTabs(PixelTheme th)
        {
            // 3 tactile 3D piano tabs above screen: X=[-82..-29], [-26..26], [29..82]
            DrawMode3DKey(-82, -29, "时钟", _mode == ClockMode.Clock, 20, 50, th);
            DrawMode3DKey(-26.5f, 26.5f, "计时", _mode == ClockMode.Timer, 21, 51, th);
            DrawMode3DKey(29, 82, "闹钟", _mode == ClockMode.Alarm, 22, 52, th);
        }

        private void DrawMode3DKey(float x0, float x1, string text, bool selected, short hitId, short partId, PixelTheme th)
        {
            bool hover = (_hoverHitId == hitId);
            bool pressed = (_pressedHitId == hitId) || selected;
            float zFront = pressed ? -28.0f : -30.5f;
            Color face = selected ? (hover ? th.AccentHover : th.AccentFace) : (hover ? th.BtnHover : th.BtnFace);
            Color txtCol = selected ? th.AccentText : th.BtnText;

            bool dot = (hitId == 21 && _timerRunning) || (hitId == 22 && _alarmEnabled);
            int tw = 66, thH = 17;
            int[] tex = GetTextLabelTex(text, tw, thH, txtCol, dot ? th.StarGold : Color.Empty);
            Draw3DKeycap(x0, -35.0f, zFront, x1, -21.5f, -26.0f, 1.0f, face, partId, hitId, tex, tw, thH);
        }

        private void Paint3DBottomKeycaps(PixelTheme th)
        {
            float y0 = 30.0f, y1 = 49.0f;

            if (_isRinging)
            {
                DrawBottomKey(-82, 26, y0, y1, "知道了 · 停止", true, 70, 60, th);
                DrawBottomKey(30, 82, y0, y1, "贪睡5分", false, 71, 61, th);
                return;
            }

            if (_mode == ClockMode.Clock)
            {
                DrawBottomKey(-82, -24, y0, y1, "番茄25分", true, 40, 60, th);
                DrawBottomKey(-20, 32, y0, y1, "小憩5分", false, 41, 61, th);
                DrawBottomKey(36, 82, y0, y1, "设闹钟", false, 42, 62, th);
            }
            else if (_mode == ClockMode.Timer)
            {
                DrawBottomKey(-82, -59, y0, y1, "+1分", false, 50, 60, th);
                DrawBottomKey(-56, -33, y0, y1, "+5分", false, 51, 61, th);
                DrawBottomKey(-30, -4, y0, y1, "+10分", false, 52, 62, th);
                DrawBottomKey(-1, 25, y0, y1, "+25分", false, 53, 63, th);
                DrawBottomKey(28, 57, y0, y1, _timerRunning ? "暂停" : "开始", true, 54, 64, th);
                DrawBottomKey(60, 82, y0, y1, "清零", false, 55, 65, th);
            }
            else
            {
                DrawBottomKey(-82, -55, y0, y1, "+1时", false, 60, 60, th);
                DrawBottomKey(-52, -22, y0, y1, "+10分", false, 61, 61, th);
                DrawBottomKey(-19, 8, y0, y1, "+1分", false, 62, 62, th);
                DrawBottomKey(11, 40, y0, y1, "08:00", false, 63, 63, th);
                DrawBottomKey(43, 82, y0, y1, _alarmEnabled ? "已开启" : "已关闭", _alarmEnabled, 64, 64, th);
            }
        }

        private void DrawBottomKey(float x0, float x1, float y0, float y1, string label, bool accent, short hitId, short partId, PixelTheme th)
        {
            bool hover = (_hoverHitId == hitId);
            bool press = (_pressedHitId == hitId);
            float zFront = press ? -28.0f : -31.8f;
            Color face = accent ? (hover ? th.AccentHover : th.AccentFace) : (hover ? th.BtnHover : th.BtnFace);
            Color txt = accent ? th.AccentText : th.BtnText;

            int tw = Math.Max(30, (int)Math.Round((x1 - x0) * 1.28f));
            int thH = 22;
            int[] tex = GetTextLabelTex(label, tw, thH, txt, Color.Empty);
            Draw3DKeycap(x0, y0, zFront, x1, y1, -26.0f, 1.3f, face, partId, hitId, tex, tw, thH);
        }

        // ==================== 3D PRIMITIVES (BOX, FRUSTUM KEYCAP, CAT EAR PRISM) ====================

        // Draw an axis-aligned 3D cuboid (z0 is front/negative, z1 is back/positive)
        private void Draw3DBox(float x0, float y0, float z0, float x1, float y1, float z1, Color baseCol, short partId, short hitId)
        {
            // Front (Z = z0, normal 0,0,-1)
            DrawLitQuad(new Vec3(x0, y0, z0), new Vec3(x1, y0, z0), new Vec3(x1, y1, z0), new Vec3(x0, y1, z0), baseCol, partId, hitId);
            // Back (Z = z1, normal 0,0,+1)
            DrawLitQuad(new Vec3(x1, y0, z1), new Vec3(x0, y0, z1), new Vec3(x0, y1, z1), new Vec3(x1, y1, z1), baseCol, partId, hitId);
            // Top (Y = y0, normal 0,-1,0)
            DrawLitQuad(new Vec3(x0, y0, z1), new Vec3(x1, y0, z1), new Vec3(x1, y0, z0), new Vec3(x0, y0, z0), baseCol, partId, hitId);
            // Bottom (Y = y1, normal 0,+1,0)
            DrawLitQuad(new Vec3(x0, y1, z0), new Vec3(x1, y1, z0), new Vec3(x1, y1, z1), new Vec3(x0, y1, z1), baseCol, partId, hitId);
            // Left (X = x0, normal -1,0,0)
            DrawLitQuad(new Vec3(x0, y0, z1), new Vec3(x0, y0, z0), new Vec3(x0, y1, z0), new Vec3(x0, y1, z1), baseCol, partId, hitId);
            // Right (X = x1, normal +1,0,0)
            DrawLitQuad(new Vec3(x1, y0, z0), new Vec3(x1, y0, z1), new Vec3(x1, y1, z1), new Vec3(x1, y1, z0), baseCol, partId, hitId);
        }

        // Draw a tapered 3D mechanical keycap (base at zBack, slightly tapered front cap at zFront, plus crisp label texture!)
        private void Draw3DKeycap(float x0, float y0, float zFront, float x1, float y1, float zBack, float taper, Color baseCol, short partId, short hitId, int[] frontTex, int texW, int texH)
        {
            Vec3 bTL = new Vec3(x0, y0, zBack);
            Vec3 bTR = new Vec3(x1, y0, zBack);
            Vec3 bBR = new Vec3(x1, y1, zBack);
            Vec3 bBL = new Vec3(x0, y1, zBack);

            Vec3 fTL = new Vec3(x0 + taper, y0 + taper, zFront);
            Vec3 fTR = new Vec3(x1 - taper, y0 + taper, zFront);
            Vec3 fBR = new Vec3(x1 - taper, y1 - taper, zFront);
            Vec3 fBL = new Vec3(x0 + taper, y1 - taper, zFront);

            // 4 sloped 3D keycap sides
            DrawLitQuad(bTL, bTR, fTR, fTL, baseCol, partId, hitId); // Top slope
            DrawLitQuad(fBL, fBR, bBR, bBL, baseCol, partId, hitId); // Bottom slope
            DrawLitQuad(bTL, fTL, fBL, bBL, baseCol, partId, hitId); // Left slope
            DrawLitQuad(fTR, bTR, bBR, fBR, baseCol, partId, hitId); // Right slope

            // Front keycap face
            DrawLitQuad(fTL, fTR, fBR, fBL, baseCol, partId, hitId);

            if (frontTex != null)
            {
                DrawTexturedQuad(
                    new Vert3D(fTL.X, fTL.Y, zFront - 0.12f, 0, 0),
                    new Vert3D(fTR.X, fTR.Y, zFront - 0.12f, texW, 0),
                    new Vert3D(fBR.X, fBR.Y, zFront - 0.12f, texW, texH),
                    new Vert3D(fBL.X, fBL.Y, zFront - 0.12f, 0, texH),
                    frontTex, texW, texH, true, partId, hitId);
            }
        }

        // Draw a thick 3D triangular wedge prism cat ear with recessed pink inner ear!
        private void Draw3DCatEar(float cx, float yBase, float yTip, float halfW, float zFront, float zBack, PixelTheme th)
        {
            short pid = (cx < 0) ? (short)26 : (short)27;
            Vec3 fTip = new Vec3(cx, yTip, zFront + 3.0f);
            Vec3 bTip = new Vec3(cx, yTip, zBack - 3.0f);
            Vec3 fL = new Vec3(cx - halfW, yBase, zFront);
            Vec3 fR = new Vec3(cx + halfW, yBase, zFront);
            Vec3 bL = new Vec3(cx - halfW, yBase, zBack);
            Vec3 bR = new Vec3(cx + halfW, yBase, zBack);

            // Front triangle
            DrawLitTri(fTip, fR, fL, th.ShellMain, pid, 1);
            // Back triangle
            DrawLitTri(bTip, bL, bR, th.ShellBack, pid, 1);
            // Left thick sloped side!
            DrawLitQuad(bTip, fTip, fL, bL, th.ShellMain, pid, 1);
            // Right thick sloped side!
            DrawLitQuad(fTip, bTip, bR, fR, th.ShellMain, pid, 1);

            // Cute pink inner ear inset triangle on front
            Vec3 iTip = new Vec3(cx, yTip + 5.5f, zFront + 2.1f);
            Vec3 iL = new Vec3(cx - halfW * 0.56f, yBase - 1.5f, zFront - 0.25f);
            Vec3 iR = new Vec3(cx + halfW * 0.56f, yBase - 1.5f, zFront - 0.25f);
            DrawSolidTri(iTip, iR, iL, th.EarInner, pid, 1);
        }

        // ==================== TRIANGLE RASTERIZATION & VOXEL BAYER LIGHTING ====================

        private void DrawLitQuad(Vec3 p0, Vec3 p1, Vec3 p2, Vec3 p3, Color baseCol, short partId, short hitId)
        {
            DrawLitTri(p0, p1, p2, baseCol, partId, hitId);
            DrawLitTri(p0, p2, p3, baseCol, partId, hitId);
        }

        private void DrawSolidQuad(Vec3 p0, Vec3 p1, Vec3 p2, Vec3 p3, Color col, short partId, short hitId)
        {
            DrawSolidTri(p0, p1, p2, col, partId, hitId);
            DrawSolidTri(p0, p2, p3, col, partId, hitId);
        }

        private void DrawLitTri(Vec3 p0, Vec3 p1, Vec3 p2, Color baseCol, short partId, short hitId)
        {
            Vec3 c = Vec3.Cross(p1 - p0, p2 - p0);
            Vec3 worldNormal = new Vec3(-c.X, -c.Y, -c.Z).Normalized();
            Vec3 viewNormal = RotateNormal(worldNormal);

            // Directional light from top-left-front
            Vec3 lightDir = new Vec3(-0.38f, -0.64f, -0.66f).Normalized();
            float ndotl = Math.Max(0.0f, Vec3.Dot(viewNormal, lightDir));

            // Quantized 5-band pixel art toon lighting + subtle Bayer 2x2 dither band!
            float intensity = 0.56f + ndotl * 0.56f; // Range [0.56 .. 1.12]
            byte shadeBand = 1;
            if (ndotl > 0.72f) shadeBand = 3;      // Top highlight face
            else if (ndotl > 0.42f) shadeBand = 2; // Front main face
            else shadeBand = 1;                    // Side deep shadow face

            Color cLow = ScaleColor(baseCol, QuantizeLight(intensity - 0.05f));
            Color cHigh = ScaleColor(baseCol, QuantizeLight(intensity + 0.05f));

            RasterizeSolidTriangle(
                ProjectVertex(new Vert3D(p0.X, p0.Y, p0.Z, 0, 0)),
                ProjectVertex(new Vert3D(p1.X, p1.Y, p1.Z, 0, 0)),
                ProjectVertex(new Vert3D(p2.X, p2.Y, p2.Z, 0, 0)),
                cLow.ToArgb(), cHigh.ToArgb(), partId, hitId, shadeBand);
        }

        private float QuantizeLight(float v)
        {
            if (v >= 1.04f) return 1.14f;
            if (v >= 0.90f) return 1.00f;
            if (v >= 0.76f) return 0.82f;
            if (v >= 0.64f) return 0.68f;
            return 0.56f;
        }

        private void DrawSolidTri(Vec3 p0, Vec3 p1, Vec3 p2, Color col, short partId, short hitId)
        {
            int argb = col.ToArgb();
            RasterizeSolidTriangle(
                ProjectVertex(new Vert3D(p0.X, p0.Y, p0.Z, 0, 0)),
                ProjectVertex(new Vert3D(p1.X, p1.Y, p1.Z, 0, 0)),
                ProjectVertex(new Vert3D(p2.X, p2.Y, p2.Z, 0, 0)),
                argb, argb, partId, hitId, 2);
        }

        private void RasterizeSolidTriangle(ProjVert v0, ProjVert v1, ProjVert v2, int colA, int colB, short partId, short hitId, byte shadeBand)
        {
            // Back-face culling in screen space (clockwise winding check)
            float area = EdgeFunc(v0.SX, v0.SY, v1.SX, v1.SY, v2.SX, v2.SY);
            if (area <= 0.01f) return;
            float invArea = 1.0f / area;

            int minX = Math.Max(1, (int)Math.Floor(Math.Min(v0.SX, Math.Min(v1.SX, v2.SX))));
            int maxX = Math.Min(LW - 2, (int)Math.Ceiling(Math.Max(v0.SX, Math.Max(v1.SX, v2.SX))));
            int minY = Math.Max(1, (int)Math.Floor(Math.Min(v0.SY, Math.Min(v1.SY, v2.SY))));
            int maxY = Math.Min(LH - 2, (int)Math.Ceiling(Math.Max(v0.SY, Math.Max(v1.SY, v2.SY))));

            for (int y = minY; y <= maxY; y++)
            {
                float py = y + 0.5f;
                int rowIdx = y * LW;
                for (int x = minX; x <= maxX; x++)
                {
                    float px = x + 0.5f;
                    float w0 = EdgeFunc(v1.SX, v1.SY, v2.SX, v2.SY, px, py);
                    float w1 = EdgeFunc(v2.SX, v2.SY, v0.SX, v0.SY, px, py);
                    float w2 = EdgeFunc(v0.SX, v0.SY, v1.SX, v1.SY, px, py);

                    if (w0 >= 0f && w1 >= 0f && w2 >= 0f)
                    {
                        w0 *= invArea; w1 *= invArea; w2 *= invArea;
                        float invZ = w0 * v0.InvZ + w1 * v1.InvZ + w2 * v2.InvZ;
                        float z = 1.0f / invZ;
                        int idx = rowIdx + x;
                        if (z < _zBuf[idx])
                        {
                            _zBuf[idx] = z;
                            // Ordered 2x2 Bayer pixel dithering between quantized shade steps!
                            int bayer = Bayer2x2[y & 1, x & 1];
                            _colorBuf[idx] = (bayer < 2) ? colA : colB;
                            _partBuf[idx] = partId;
                            if (hitId > 0) _hitBuf[idx] = hitId;
                            _shadeBuf[idx] = shadeBand;
                        }
                    }
                }
            }
        }

        private void DrawTexturedQuad(Vert3D v0, Vert3D v1, Vert3D v2, Vert3D v3, int[] tex, int tw, int th, bool alphaTest, short partId, short hitId)
        {
            ProjVert p0 = ProjectVertex(v0);
            ProjVert p1 = ProjectVertex(v1);
            ProjVert p2 = ProjectVertex(v2);
            ProjVert p3 = ProjectVertex(v3);

            RasterizeTexturedTri(p0, p1, p2, tex, tw, th, alphaTest, partId, hitId);
            RasterizeTexturedTri(p0, p2, p3, tex, tw, th, alphaTest, partId, hitId);
        }

        private void RasterizeTexturedTri(ProjVert v0, ProjVert v1, ProjVert v2, int[] tex, int tw, int th, bool alphaTest, short partId, short hitId)
        {
            float area = EdgeFunc(v0.SX, v0.SY, v1.SX, v1.SY, v2.SX, v2.SY);
            if (area <= 0.01f) return;
            float invArea = 1.0f / area;

            int minX = Math.Max(1, (int)Math.Floor(Math.Min(v0.SX, Math.Min(v1.SX, v2.SX))));
            int maxX = Math.Min(LW - 2, (int)Math.Ceiling(Math.Max(v0.SX, Math.Max(v1.SX, v2.SX))));
            int minY = Math.Max(1, (int)Math.Floor(Math.Min(v0.SY, Math.Min(v1.SY, v2.SY))));
            int maxY = Math.Min(LH - 2, (int)Math.Ceiling(Math.Max(v0.SY, Math.Max(v1.SY, v2.SY))));

            for (int y = minY; y <= maxY; y++)
            {
                float py = y + 0.5f;
                int rowIdx = y * LW;
                for (int x = minX; x <= maxX; x++)
                {
                    float px = x + 0.5f;
                    float w0 = EdgeFunc(v1.SX, v1.SY, v2.SX, v2.SY, px, py);
                    float w1 = EdgeFunc(v2.SX, v2.SY, v0.SX, v0.SY, px, py);
                    float w2 = EdgeFunc(v0.SX, v0.SY, v1.SX, v1.SY, px, py);

                    if (w0 >= 0f && w1 >= 0f && w2 >= 0f)
                    {
                        w0 *= invArea; w1 *= invArea; w2 *= invArea;
                        float invZ = w0 * v0.InvZ + w1 * v1.InvZ + w2 * v2.InvZ;
                        float z = 1.0f / invZ;
                        int idx = rowIdx + x;
                        if (z <= _zBuf[idx] + 0.3f)
                        {
                            float u = (w0 * v0.UOverZ + w1 * v1.UOverZ + w2 * v2.UOverZ) * z;
                            float v = (w0 * v0.VOverZ + w1 * v1.VOverZ + w2 * v2.VOverZ) * z;
                            int iu = Math.Max(0, Math.Min(tw - 1, (int)u));
                            int iv = Math.Max(0, Math.Min(th - 1, (int)v));
                            int texel = tex[iv * tw + iu];
                            if (alphaTest && (((uint)texel >> 24) < 128))
                            {
                                if (hitId > 0 && z < _zBuf[idx] + 0.5f) _hitBuf[idx] = hitId;
                                continue;
                            }
                            _zBuf[idx] = z;
                            _colorBuf[idx] = texel;
                            _partBuf[idx] = partId;
                            if (hitId > 0) _hitBuf[idx] = hitId;
                            _shadeBuf[idx] = 2;
                        }
                    }
                }
            }
        }

        private void Stamp3DPickQuad(float x0, float y0, float y1, float x1, float z, short hitId)
        {
            ProjVert p0 = ProjectVertex(new Vert3D(x0, y0, z, 0, 0));
            ProjVert p1 = ProjectVertex(new Vert3D(x1, y0, z, 0, 0));
            ProjVert p2 = ProjectVertex(new Vert3D(x1, y1, z, 0, 0));
            ProjVert p3 = ProjectVertex(new Vert3D(x0, y1, z, 0, 0));
            StampPickTri(p0, p1, p2, hitId);
            StampPickTri(p0, p2, p3, hitId);
        }

        private void StampPickTri(ProjVert v0, ProjVert v1, ProjVert v2, short hitId)
        {
            float area = EdgeFunc(v0.SX, v0.SY, v1.SX, v1.SY, v2.SX, v2.SY);
            if (area <= 0.01f) return;
            float invArea = 1.0f / area;

            int minX = Math.Max(1, (int)Math.Floor(Math.Min(v0.SX, Math.Min(v1.SX, v2.SX))));
            int maxX = Math.Min(LW - 2, (int)Math.Ceiling(Math.Max(v0.SX, Math.Max(v1.SX, v2.SX))));
            int minY = Math.Max(1, (int)Math.Floor(Math.Min(v0.SY, Math.Min(v1.SY, v2.SY))));
            int maxY = Math.Min(LH - 2, (int)Math.Ceiling(Math.Max(v0.SY, Math.Max(v1.SY, v2.SY))));

            for (int y = minY; y <= maxY; y++)
            {
                float py = y + 0.5f;
                int rowIdx = y * LW;
                for (int x = minX; x <= maxX; x++)
                {
                    float px = x + 0.5f;
                    float w0 = EdgeFunc(v1.SX, v1.SY, v2.SX, v2.SY, px, py);
                    float w1 = EdgeFunc(v2.SX, v2.SY, v0.SX, v0.SY, px, py);
                    float w2 = EdgeFunc(v0.SX, v0.SY, v1.SX, v1.SY, px, py);
                    if (w0 >= 0f && w1 >= 0f && w2 >= 0f)
                    {
                        w0 *= invArea; w1 *= invArea; w2 *= invArea;
                        float z = 1.0f / (w0 * v0.InvZ + w1 * v1.InvZ + w2 * v2.InvZ);
                        int idx = rowIdx + x;
                        if (Math.Abs(z - _zBuf[idx]) < 5.0f)
                        {
                            _hitBuf[idx] = hitId;
                        }
                    }
                }
            }
        }

        private void DrawDesktopDropShadow()
        {
            // Project a subtle pixel-dithered oval shadow underneath the 3D clock
            Vec3 center = TransformToView(new Vec3(0, 68 - _bobY, 8));
            int cx = (int)(LW * 0.5f + center.X * FOCAL_LEN / center.Z);
            int cy = (int)(LH * 0.5f + center.Y * FOCAL_LEN / center.Z);
            int rx = 128;
            int ry = 14;
            int shadowCol = Color.FromArgb(88, 12, 10, 24).ToArgb();

            for (int y = Math.Max(0, cy - ry); y <= Math.Min(LH - 1, cy + ry); y++)
            {
                float ny = (y - cy) / (float)ry;
                for (int x = Math.Max(0, cx - rx); x <= Math.Min(LW - 1, cx + rx); x++)
                {
                    float nx = (x - cx) / (float)rx;
                    float d2 = nx * nx + ny * ny;
                    if (d2 <= 1.0f)
                    {
                        // Pixel checkerboard dither at outer rim of shadow!
                        if (d2 > 0.68f && ((x + y) & 1) == 1) continue;
                        _colorBuf[y * LW + x] = shadowCol;
                    }
                }
            }
        }

        // 1px Pixel Art Silhouette Outline & 3D Edge Crease Pass!
        private void ApplyPixelArtOutlinePass(PixelTheme th)
        {
            Array.Copy(_colorBuf, _postBuf, LW * LH);
            int outlineArgb = th.Outline.ToArgb();

            for (int y = 1; y < LH - 1; y++)
            {
                int row = y * LW;
                for (int x = 1; x < LW - 1; x++)
                {
                    int idx = row + x;
                    short p = _partBuf[idx];

                    // 1. Exterior 1px crisp pixel silhouette outline around the entire 3D model!
                    if (p == 0)
                    {
                        if (_partBuf[idx - 1] > 0 || _partBuf[idx + 1] > 0 ||
                            _partBuf[idx - LW] > 0 || _partBuf[idx + LW] > 0)
                        {
                            _postBuf[idx] = outlineArgb;
                        }
                        continue;
                    }

                    // Skip LCD interior from crease lines so digits stay super clean
                    if (p == 35) continue;

                    // 2. Interior depth / part boundary 1px pixel crease lines (buttons, waist band, recessed bevels!)
                    short pR = _partBuf[idx + 1];
                    short pD = _partBuf[idx + LW];
                    if ((pR > 0 && pR != p && !(p == 12 && pR == 13)) ||
                        (pD > 0 && pD != p && !(p == 12 && pD == 13)))
                    {
                        float dzR = Math.Abs(_zBuf[idx] - _zBuf[idx + 1]);
                        float dzD = Math.Abs(_zBuf[idx] - _zBuf[idx + LW]);
                        if (dzR > 1.8f || dzD > 1.8f || p >= 40 || pR >= 40 || pD >= 40 || p == 11 || pR == 11 || pD == 11)
                        {
                            _postBuf[idx] = DarkenInt(_colorBuf[idx], 0.52f);
                            continue;
                        }
                    }

                    // 3. Subtle 1px top/side bevel highlight along 3D normal crease transitions (e.g. front face meeting top/side face!)
                    byte sb = _shadeBuf[idx];
                    if (sb == 2 && (_shadeBuf[idx - LW] == 3 || _shadeBuf[idx - 1] != sb && _partBuf[idx - 1] == p))
                    {
                        _postBuf[idx] = BrightenInt(_colorBuf[idx], 1.16f);
                    }
                }
            }
        }

        private static float EdgeFunc(float ax, float ay, float bx, float by, float px, float py)
        {
            return (bx - ax) * (py - ay) - (by - ay) * (px - ax);
        }

        // ==================== LCD 2-LAYER TEXTURES & LABEL CACHE ====================

        private void UpdateLcdTextures(PixelTheme th)
        {
            bool alertFlash = _isRinging && (_animTick % 6 < 3);

            using (Graphics gBg = Graphics.FromImage(_lcdBgBmp))
            using (Graphics gFg = Graphics.FromImage(_lcdFgBmp))
            {
                gBg.InterpolationMode = InterpolationMode.NearestNeighbor;
                gBg.SmoothingMode = SmoothingMode.None;
                gBg.TextRenderingHint = TextRenderingHint.SingleBitPerPixelGridFit;

                gFg.InterpolationMode = InterpolationMode.NearestNeighbor;
                gFg.SmoothingMode = SmoothingMode.None;
                gFg.TextRenderingHint = TextRenderingHint.SingleBitPerPixelGridFit;

                Color bgCol = alertFlash ? th.ScreenBgAlert : th.ScreenBg;
                gBg.Clear(bgCol);
                gFg.Clear(Color.Transparent);

                // Subtle pixel scanlines on backplane
                Color scanCol = Color.FromArgb(
                    Math.Max(0, bgCol.R - 6),
                    Math.Max(0, bgCol.G - 6),
                    Math.Max(0, bgCol.B - 6));
                using (Pen pScan = new Pen(scanCol))
                {
                    for (int y = 1; y < SCR_H; y += 2)
                        gBg.DrawLine(pScan, 0, y, SCR_W - 1, y);
                }

                if (_isRinging)
                {
                    DrawBitmapText3x5(_lcdFgBmp, "!!! TIME UP · XIAOWEI ALERT !!!", 6, 4, alertFlash ? th.StarGold : th.ScreenDigit);
                    PaintLcdPixelCat(_lcdFgBmp, 158, 13, th, true);

                    gFg.SetClip(new Rectangle(4, 14, 148, 48));
                    DrawPixelBellIcon(_lcdFgBmp, 6, 17, alertFlash ? th.StarGold : th.ScreenDigit);
                    DrawBoldPixelString(gFg, _ringTitle, _cnPixelFont, alertFlash ? Color.White : th.StarGold, 16, 15);

                    string msg = _ringMessage ?? "";
                    if (msg.Length <= 11)
                    {
                        DrawBoldPixelString(gFg, msg, _cnPixelFont, th.ScreenDigit, 6, 33);
                    }
                    else
                    {
                        string l1 = msg.Substring(0, 11);
                        string l2 = msg.Substring(11);
                        if (l2.Length > 11) l2 = l2.Substring(0, 10) + "…";
                        DrawBoldPixelString(gFg, l1, _cnPixelFont, th.ScreenDigit, 6, 31);
                        DrawBoldPixelString(gFg, l2, _cnPixelFont, th.ScreenSubText, 6, 46);
                    }
                    gFg.ResetClip();
                }
                else
                {
                    DateTime now = _previewMode ? new DateTime(2027, 1, 1, 22, 35, 48) : DateTime.Now;

                    string topHeader;
                    if (_mode == ClockMode.Clock)
                    {
                        string[] dows = new string[] { "SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT" };
                        topHeader = string.Format("{0:yyyy-MM-dd}  {1}", now, dows[(int)now.DayOfWeek]);
                    }
                    else if (_mode == ClockMode.Timer)
                    {
                        topHeader = _timerRunning ? "COUNTDOWN · RUNNING" : "TIMER · WHEEL SET";
                    }
                    else
                    {
                        topHeader = _alarmEnabled ? "DAILY ALARM · [ON]" : "DAILY ALARM · [OFF]";
                    }
                    DrawBitmapText3x5(_lcdBgBmp, topHeader, 6, 4, th.ScreenSubText);
                    if (_timerRunning) DrawBitmapText3x5(_lcdFgBmp, "TMR", 150, 4, th.StarGold);
                    if (_alarmEnabled) DrawBitmapText3x5(_lcdFgBmp, "ALM", 170, 4, th.EarInner);

                    int d1, d2, d3, d4, d5, d6;
                    bool showSeconds = true;
                    bool blinkColons = true;

                    if (_mode == ClockMode.Clock)
                    {
                        d1 = now.Hour / 10; d2 = now.Hour % 10;
                        d3 = now.Minute / 10; d4 = now.Minute % 10;
                        d5 = now.Second / 10; d6 = now.Second % 10;
                        blinkColons = (now.Millisecond < 650) || _previewMode;
                    }
                    else if (_mode == ClockMode.Timer)
                    {
                        int total = Math.Max(0, _timerRemainingSeconds);
                        int hh = total / 3600;
                        int mm = (total % 3600) / 60;
                        int ss = total % 60;
                        d1 = (hh / 10) % 10; d2 = hh % 10;
                        d3 = mm / 10; d4 = mm % 10;
                        d5 = ss / 10; d6 = ss % 10;
                        blinkColons = !_timerRunning || (_animTick % 20 < 12);
                    }
                    else
                    {
                        d1 = _alarmHour / 10; d2 = _alarmHour % 10;
                        d3 = _alarmMinute / 10; d4 = _alarmMinute % 10;
                        d5 = 0; d6 = 0;
                        showSeconds = false;
                    }

                    // Ghost segments drawn on DEEP backplane (_lcdBgBmp), lit segments on FLOATING front glass (_lcdFgBmp)!
                    int by = 15;
                    Draw7SegLayered(_lcdBgBmp, _lcdFgBmp, 6, by, d1, th.ScreenDigit, th.ScreenGhost);
                    Draw7SegLayered(_lcdBgBmp, _lcdFgBmp, 24, by, d2, th.ScreenDigit, th.ScreenGhost);
                    DrawPixelColon(blinkColons ? _lcdFgBmp : _lcdBgBmp, 43, by, blinkColons ? th.StarGold : th.ScreenGhost);
                    Draw7SegLayered(_lcdBgBmp, _lcdFgBmp, 50, by, d3, th.ScreenDigit, th.ScreenGhost);
                    Draw7SegLayered(_lcdBgBmp, _lcdFgBmp, 68, by, d4, th.ScreenDigit, th.ScreenGhost);

                    if (showSeconds)
                    {
                        DrawPixelColon(blinkColons ? _lcdFgBmp : _lcdBgBmp, 87, by, blinkColons ? th.StarGold : th.ScreenGhost);
                        Draw7SegLayered(_lcdBgBmp, _lcdFgBmp, 94, by, d5, th.ScreenDigit, th.ScreenGhost);
                        Draw7SegLayered(_lcdBgBmp, _lcdFgBmp, 112, by, d6, th.ScreenDigit, th.ScreenGhost);
                    }
                    else
                    {
                        Color badgeBg = _alarmEnabled ? th.StarGold : th.ScreenGhost;
                        Color badgeFg = _alarmEnabled ? th.ScreenBg : th.ScreenSubText;
                        using (Brush bBadge = new SolidBrush(badgeBg))
                            gFg.FillRectangle(bBadge, 96, 20, 32, 16);
                        DrawBitmapText3x5(_lcdFgBmp, _alarmEnabled ? "ON" : "OFF", _alarmEnabled ? 108 : 105, 26, badgeFg);
                    }

                    // Wheel adjust arrows on hover
                    if ((_mode == ClockMode.Timer && !_timerRunning) || _mode == ClockMode.Alarm)
                    {
                        if (_hoverHitId == 30) DrawAdjustArrows(_lcdFgBmp, 22, 11, 43, th.StarGold);
                        else if (_hoverHitId == 31) DrawAdjustArrows(_lcdFgBmp, 66, 11, 43, th.StarGold);
                        else if (_hoverHitId == 32 && _mode == ClockMode.Timer) DrawAdjustArrows(_lcdFgBmp, 110, 11, 43, th.StarGold);
                    }

                    // Floating Xiaowei heterochromia pixel cat mascot!
                    PaintLcdPixelCat(_lcdFgBmp, 158, 13, th, false);

                    // Bottom status / interactive hover hint line!
                    gFg.SetClip(new Rectangle(4, 48, SCR_W - 8, 16));
                    string bottomText;
                    Color bottomCol = th.ScreenSubText;

                    string hoverHint;
                    if (_hoverHitId > 1 && _hitHints.TryGetValue(_hoverHitId, out hoverHint) && !string.IsNullOrEmpty(hoverHint))
                    {
                        bottomText = "▶ " + hoverHint;
                        bottomCol = th.StarGold;
                    }
                    else if (_mode == ClockMode.Clock)
                    {
                        if (_timerRunning)
                            bottomText = "倒计时 " + FormatHMS(_timerRemainingSeconds) + " · " + _timerNote;
                        else if (_alarmEnabled)
                            bottomText = string.Format("闹钟 {0:D2}:{1:D2} · {2}", _alarmHour, _alarmMinute, _alarmNote);
                        else
                            bottomText = "✦ " + GetGreetingLine(now) + "～";
                    }
                    else if (_mode == ClockMode.Timer)
                    {
                        bottomText = "备注: " + _timerNote;
                    }
                    else
                    {
                        bottomText = GetAlarmCountdownText(now) + " · " + _alarmNote;
                    }

                    DrawBoldPixelString(gFg, bottomText, _cnPixelFont, bottomCol, 6, 50);
                    gFg.ResetClip();
                }
            }

            CopyBitmapToBuffer(_lcdBgBmp, _lcdBgPixels);
            CopyBitmapToBuffer(_lcdFgBmp, _lcdFgPixels);
        }

        // Crisp 12px bitmap pixel text without double-stroke clogging!
        private static void DrawBoldPixelString(Graphics g, string text, Font font, Color col, int x, int y)
        {
            using (Brush b = new SolidBrush(col))
            {
                g.DrawString(text, font, b, x, y, StringFormat.GenericTypographic);
            }
        }

        private int[] GetTextLabelTex(string text, int tw, int thH, Color txtCol, Color badgeDotCol)
        {
            string key = string.Format("lbl_{0}_{1}_{2}_{3}_{4}", text, tw, thH, txtCol.ToArgb(), badgeDotCol.ToArgb());
            int[] tex;
            if (_labelTexCache.TryGetValue(key, out tex)) return tex;

            using (Bitmap b = new Bitmap(tw, thH, PixelFormat.Format32bppArgb))
            {
                b.SetResolution(96f, 96f);
                using (Graphics g = Graphics.FromImage(b))
                {
                    g.InterpolationMode = InterpolationMode.NearestNeighbor;
                    g.SmoothingMode = SmoothingMode.None;
                    g.TextRenderingHint = TextRenderingHint.SingleBitPerPixelGridFit;
                    g.Clear(Color.Transparent);

                    SizeF sz = g.MeasureString(text, _cnPixelFont, 1000, StringFormat.GenericTypographic);
                    int tx = Math.Max(1, (int)Math.Round((tw - sz.Width - 1) / 2.0));
                    int ty = Math.Max(1, (int)Math.Round((thH - sz.Height) / 2.0));
                    DrawBoldPixelString(g, text, _cnPixelFont, txtCol, tx, ty);

                    if (badgeDotCol != Color.Empty)
                    {
                        using (Brush bd = new SolidBrush(badgeDotCol))
                            g.FillRectangle(bd, tw - 6, 3, 3, 3);
                    }
                }
                tex = ExtractPixels(b);
            }
            if (_labelTexCache.Count > 180) _labelTexCache.Clear();
            _labelTexCache[key] = tex;
            return tex;
        }

        private int[] GetMiniIconTex(string iconType, Color fg, PixelTheme th)
        {
            string key = string.Format("ico_{0}_{1}_{2}", iconType, fg.ToArgb(), _themeIndex);
            int[] tex;
            if (_labelTexCache.TryGetValue(key, out tex)) return tex;

            using (Bitmap bmp = new Bitmap(12, 10, PixelFormat.Format32bppArgb))
            {
                int cx = 3, cy = 2;
                if (iconType == "theme")
                {
                    Fill2x2(bmp, cx, cy + 1, th.StarGold);
                    Fill2x2(bmp, cx + 4, cy + 1, th.EarInner);
                    Fill2x2(bmp, cx, cy + 4, th.ScreenDigit);
                    Fill2x2(bmp, cx + 4, cy + 4, Color.White);
                }
                else if (iconType == "snd1" || iconType == "snd0")
                {
                    bmp.SetPixel(cx + 1, cy + 2, fg);
                    for (int dy = 1; dy <= 3; dy++) bmp.SetPixel(cx + 2, cy + dy, fg);
                    for (int dy = 0; dy <= 4; dy++) bmp.SetPixel(cx + 3, cy + dy, fg);
                    if (iconType == "snd1")
                    {
                        bmp.SetPixel(cx + 5, cy + 1, th.StarGold);
                        bmp.SetPixel(cx + 5, cy + 3, th.StarGold);
                    }
                    else
                    {
                        bmp.SetPixel(cx + 5, cy + 2, fg);
                    }
                }
                else if (iconType == "pin")
                {
                    for (int dx = 1; dx <= 4; dx++) bmp.SetPixel(cx + dx, cy, fg);
                    bmp.SetPixel(cx + 2, cy + 1, fg); bmp.SetPixel(cx + 3, cy + 1, fg);
                    for (int dx = 1; dx <= 4; dx++) bmp.SetPixel(cx + dx, cy + 2, fg);
                    bmp.SetPixel(cx + 2, cy + 3, fg); bmp.SetPixel(cx + 2, cy + 4, fg);
                }
                else if (iconType == "3d1" || iconType == "3d0")
                {
                    DrawBitmapText3x5(bmp, "3D", 2, 2, fg);
                }
                else if (iconType.EndsWith("X"))
                {
                    DrawBitmapText3x5(bmp, iconType, 2, 2, fg);
                }
                else if (iconType == "hide")
                {
                    for (int dx = 1; dx <= 5; dx++)
                    {
                        bmp.SetPixel(cx + dx, cy + 3, fg);
                        bmp.SetPixel(cx + dx, cy + 4, fg);
                    }
                }
                else if (iconType == "close")
                {
                    for (int i = 0; i < 5; i++)
                    {
                        bmp.SetPixel(cx + 1 + i, cy + i, fg);
                        bmp.SetPixel(cx + 5 - i, cy + i, fg);
                    }
                }
                tex = ExtractPixels(bmp);
            }
            _labelTexCache[key] = tex;
            return tex;
        }

        private static void Fill2x2(Bitmap b, int x, int y, Color c)
        {
            b.SetPixel(x, y, c); b.SetPixel(x + 1, y, c);
            b.SetPixel(x, y + 1, c); b.SetPixel(x + 1, y + 1, c);
        }

        private void Draw7SegLayered(Bitmap bgBmp, Bitmap fgBmp, int x, int y, int digit, Color onCol, Color offCol)
        {
            int[] masks = new int[] { 0x77, 0x24, 0x5D, 0x6D, 0x2E, 0x6B, 0x7B, 0x25, 0x7F, 0x6F };
            int m = masks[Math.Abs(digit) % 10];

            DrawHSeg((m & 0x01) != 0 ? fgBmp : bgBmp, x + 2, y + 0, 11, (m & 0x01) != 0 ? onCol : offCol);
            DrawHSeg((m & 0x08) != 0 ? fgBmp : bgBmp, x + 2, y + 12, 11, (m & 0x08) != 0 ? onCol : offCol);
            DrawHSeg((m & 0x40) != 0 ? fgBmp : bgBmp, x + 2, y + 24, 11, (m & 0x40) != 0 ? onCol : offCol);

            DrawVSeg((m & 0x02) != 0 ? fgBmp : bgBmp, x + 0, y + 2, 9, (m & 0x02) != 0 ? onCol : offCol);
            DrawVSeg((m & 0x04) != 0 ? fgBmp : bgBmp, x + 12, y + 2, 9, (m & 0x04) != 0 ? onCol : offCol);
            DrawVSeg((m & 0x10) != 0 ? fgBmp : bgBmp, x + 0, y + 14, 9, (m & 0x10) != 0 ? onCol : offCol);
            DrawVSeg((m & 0x20) != 0 ? fgBmp : bgBmp, x + 12, y + 14, 9, (m & 0x20) != 0 ? onCol : offCol);
        }

        private static void DrawHSeg(Bitmap bmp, int x, int y, int w, Color c)
        {
            for (int dx = 1; dx < w - 1; dx++) bmp.SetPixel(x + dx, y, c);
            for (int dx = 0; dx < w; dx++) bmp.SetPixel(x + dx, y + 1, c);
            for (int dx = 1; dx < w - 1; dx++) bmp.SetPixel(x + dx, y + 2, c);
        }

        private static void DrawVSeg(Bitmap bmp, int x, int y, int h, Color c)
        {
            for (int dy = 1; dy < h - 1; dy++) bmp.SetPixel(x, y + dy, c);
            for (int dy = 0; dy < h; dy++) bmp.SetPixel(x + 1, y + dy, c);
            for (int dy = 1; dy < h - 1; dy++) bmp.SetPixel(x + 2, y + dy, c);
        }

        private static void DrawPixelColon(Bitmap bmp, int x, int y, Color c)
        {
            for (int dy = 0; dy < 3; dy++)
            {
                for (int dx = 0; dx < 3; dx++)
                {
                    bmp.SetPixel(x + dx, y + 7 + dy, c);
                    bmp.SetPixel(x + dx, y + 17 + dy, c);
                }
            }
        }

        private static void DrawAdjustArrows(Bitmap bmp, int cx, int topY, int botY, Color c)
        {
            bmp.SetPixel(cx, topY, c);
            for (int dx = -1; dx <= 1; dx++) bmp.SetPixel(cx + dx, topY + 1, c);
            for (int dx = -2; dx <= 2; dx++) bmp.SetPixel(cx + dx, topY + 2, c);

            for (int dx = -2; dx <= 2; dx++) bmp.SetPixel(cx + dx, botY, c);
            for (int dx = -1; dx <= 1; dx++) bmp.SetPixel(cx + dx, botY + 1, c);
            bmp.SetPixel(cx, botY + 2, c);
        }

        private static void DrawFourPointStar(Bitmap bmp, int cx, int cy, Color c)
        {
            bmp.SetPixel(cx, cy - 2, c);
            bmp.SetPixel(cx, cy - 1, c);
            for (int dx = -2; dx <= 2; dx++) bmp.SetPixel(cx + dx, cy, c);
            bmp.SetPixel(cx, cy + 1, c);
            bmp.SetPixel(cx, cy + 2, c);
        }

        private void PaintLcdPixelCat(Bitmap bmp, int ox, int oy, PixelTheme th, bool excited)
        {
            bool blink = !excited && ((_animTick % 72) < 4);
            bool bounce = excited ? (_animTick % 4 < 2) : (_timerRunning && (_animTick % 20 < 10));
            int dy = bounce ? -1 : 0;

            string[] catSprite = new string[]
            {
                "...EE..........EE...",
                "..EPPE........EPPE..",
                "..EPPPE......EPPPE..",
                ".EEEEEEEEEEEEEEEEEE.",
                ".EBBBBBBBBBBBBBBBBE.",
                "EBBBBBBBBYYBBBBBBBBE",
                "EBBBBBBBBYYBBBBBBBBE",
                "EBBBBBBBBBBBBBBBBBB.",
                "EBBBPPBBBBBBBBGGGBBE",
                "EBBBPPBBBBBBBBGGGBBE",
                "EBBBBBBBBMMBBBBBBBBE",
                ".EBBBBBB.MM.BBBBBB..",
                "..EEEEEEEEEEEEEEEE..",
                "....EBBBBBBBBBBBE...",
                "....EBBBBBBBBBBBE..T",
                "....EBBBE..EBBBBE.TT",
                "....EEEEE..EEEEEE.T."
            };

            for (int y = 0; y < catSprite.Length; y++)
            {
                string row = catSprite[y];
                for (int x = 0; x < row.Length; x++)
                {
                    char c = row[x];
                    if (c == '.') continue;
                    int px = ox + x;
                    int py = oy + 6 + y + dy;
                    if (px < 0 || px >= bmp.Width || py < 0 || py >= bmp.Height) continue;

                    Color col = th.ScreenDigit;
                    if (c == 'E') col = th.ScreenDigit;
                    else if (c == 'B') col = th.ScreenBg;
                    else if (c == 'P') col = (y >= 8 && blink) ? ((y == 9) ? th.EarInner : th.ScreenBg) : th.EarInner;
                    else if (c == 'G') col = (y >= 8 && blink) ? ((y == 9) ? th.StarGold : th.ScreenBg) : th.StarGold;
                    else if (c == 'Y') col = th.StarGold;
                    else if (c == 'M') col = th.EarInner;
                    else if (c == 'T')
                    {
                        py += ((_animTick / 8) % 2 == 0) ? 0 : -1;
                        if (py < 0 || py >= bmp.Height) continue;
                        col = th.ScreenSubText;
                    }
                    bmp.SetPixel(px, py, col);
                }
            }

            if (excited || _timerRunning)
            {
                int ny = oy + ((_animTick / 6) % 3);
                bmp.SetPixel(ox + 22, ny + 2, th.StarGold);
                bmp.SetPixel(ox + 23, ny + 2, th.StarGold);
                bmp.SetPixel(ox + 23, ny + 3, th.StarGold);
                bmp.SetPixel(ox + 23, ny + 4, th.StarGold);
                bmp.SetPixel(ox + 21, ny + 4, th.StarGold);
                bmp.SetPixel(ox + 22, ny + 4, th.StarGold);
            }
        }

        public static void DrawPixelBellIcon(Bitmap bmp, int ox, int oy, Color col)
        {
            string[] bell = new string[]
            {
                "...#...",
                "..###..",
                ".#####.",
                ".#####.",
                ".#####.",
                "#######",
                "...#..."
            };
            for (int y = 0; y < bell.Length; y++)
                for (int x = 0; x < bell[y].Length; x++)
                    if (bell[y][x] == '#') bmp.SetPixel(ox + x, oy + y, col);
        }

        public static void DrawPixelString(Graphics g, string text, Font font, Color col, int x, int y)
        {
            using (Brush b = new SolidBrush(col))
                g.DrawString(text, font, b, x, y, StringFormat.GenericTypographic);
        }

        public static void DrawCenteredPixelString(Graphics g, string text, Font font, Color col, Rectangle box, int yOffset)
        {
            Region oldClip = g.Clip;
            g.SetClip(new Rectangle(box.X + 1, box.Y + 1, box.Width - 2, box.Height - 2));
            SizeF sz = g.MeasureString(text, font, 1000, StringFormat.GenericTypographic);
            int tx = box.X + (int)Math.Round((box.Width - sz.Width) / 2.0);
            int ty = box.Y + yOffset + (int)Math.Round((box.Height - sz.Height) / 2.0);
            using (Brush b = new SolidBrush(col))
                g.DrawString(text, font, b, tx, ty, StringFormat.GenericTypographic);
            g.Clip = oldClip;
        }

        private static int[] ExtractPixels(Bitmap bmp)
        {
            int w = bmp.Width, h = bmp.Height;
            int[] dst = new int[w * h];
            CopyBitmapToBuffer(bmp, dst);
            return dst;
        }

        private static void CopyBitmapToBuffer(Bitmap bmp, int[] dst)
        {
            BitmapData bd = bmp.LockBits(new Rectangle(0, 0, bmp.Width, bmp.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
            try
            {
                Marshal.Copy(bd.Scan0, dst, 0, bmp.Width * bmp.Height);
            }
            finally
            {
                bmp.UnlockBits(bd);
            }
        }

        // ==================== 3D PICK BUFFER MOUSE & WHEEL INTERACTION ====================

        private short PickAtClientPoint(int clientX, int clientY)
        {
            int lx = clientX / _scale;
            int ly = clientY / _scale;
            if (lx < 0 || lx >= LW || ly < 0 || ly >= LH) return 0;
            return _hitBuf[ly * LW + lx];
        }

        protected override void OnMouseMove(MouseEventArgs e)
        {
            base.OnMouseMove(e);
            if (_windowDragging)
            {
                Point cur = Cursor.Position;
                this.Location = new Point(
                    _dragStartForm.X + (cur.X - _dragStartMouse.X),
                    _dragStartForm.Y + (cur.Y - _dragStartMouse.Y));
                if (!_previewMode) RenderAndPresentLayeredFrame();
                return;
            }

            if (_orbitDragging)
            {
                Point cur = Cursor.Position;
                float dx = (cur.X - _orbitStartMouse.X) * 0.008f;
                float dy = (cur.Y - _orbitStartMouse.Y) * 0.006f;
                _manualYawOffset = Math.Max(-0.55f, Math.Min(0.55f, _dragBaseYaw + dx));
                _manualPitchOffset = Math.Max(-0.35f, Math.Min(0.35f, _dragBasePitch - dy));
                return;
            }

            short hid = PickAtClientPoint(e.X, e.Y);
            if (hid != _hoverHitId)
            {
                _hoverHitId = hid;
                if (hid == 0 || hid == 1 || (hid >= 30 && hid <= 32 && _mode == ClockMode.Clock))
                    this.Cursor = Cursors.SizeAll;
                else
                    this.Cursor = Cursors.Hand;
            }
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            base.OnMouseLeave(e);
            _hoverHitId = 0;
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            base.OnMouseDown(e);
            short hid = PickAtClientPoint(e.X, e.Y);

            // Right-drag on clock shell lets user freely rotate & inspect the thick 3D pixel model!
            if (e.Button == MouseButtons.Right && (hid <= 1 || (hid >= 30 && hid <= 32)))
            {
                _orbitDragging = true;
                _orbitStartMouse = Cursor.Position;
                _dragBaseYaw = _manualYawOffset;
                _dragBasePitch = _manualPitchOffset;
                return;
            }

            if (hid > 1)
            {
                string zoneName;
                if (_hitIdNames.TryGetValue(hid, out zoneName))
                {
                    // In Clock mode, clicking the LCD screen just drags the clock cleanly
                    if (_mode == ClockMode.Clock && zoneName.StartsWith("scr_"))
                    {
                        StartWindowDrag();
                        return;
                    }
                    _pressedHitId = hid;
                    HandleZoneClick(zoneName, e.Button == MouseButtons.Right);
                    return;
                }
            }

            if (e.Button == MouseButtons.Left)
            {
                if (_isRinging) { StopRinging(); return; }
                StartWindowDrag();
            }
        }

        private void StartWindowDrag()
        {
            _windowDragging = true;
            _dragStartMouse = Cursor.Position;
            _dragStartForm = this.Location;
        }

        protected override void OnMouseUp(MouseEventArgs e)
        {
            base.OnMouseUp(e);
            _windowDragging = false;
            _orbitDragging = false;
            _pressedHitId = 0;
        }

        protected override void OnMouseWheel(MouseEventArgs e)
        {
            base.OnMouseWheel(e);
            if (_isRinging) return;

            short hid = PickAtClientPoint(e.X, e.Y);
            int delta = (e.Delta > 0) ? 1 : -1;

            if (_mode == ClockMode.Timer && !_timerRunning)
            {
                if (hid == 30) AdjustTimerSeconds(delta * 3600);
                else if (hid == 31) AdjustTimerSeconds(delta * 60);
                else if (hid == 32) AdjustTimerSeconds(delta);
            }
            else if (_mode == ClockMode.Alarm)
            {
                if (hid == 30)
                {
                    _alarmHour = (_alarmHour + delta + 24) % 24;
                    PlayBlip();
                    SaveConfig();
                }
                else if (hid == 31 || hid == 32)
                {
                    _alarmMinute = (_alarmMinute + delta + 60) % 60;
                    PlayBlip();
                    SaveConfig();
                }
            }
        }

        protected override void OnKeyDown(KeyEventArgs e)
        {
            base.OnKeyDown(e);
            if (_isRinging)
            {
                if (e.KeyCode == Keys.Space || e.KeyCode == Keys.Enter || e.KeyCode == Keys.Escape)
                    StopRinging();
                return;
            }
            if (_mode == ClockMode.Timer)
            {
                if (e.KeyCode == Keys.Space) ToggleTimerStartPause();
                else if (e.KeyCode == Keys.R) ResetTimer();
            }
        }

        private void HandleZoneClick(string id, bool rightClick)
        {
            int sign = rightClick ? -1 : 1;

            if (id == "top_bar")
            {
                if (_isRinging) StopRinging();
                else CycleTheme();
                return;
            }

            if (id == "ring_stop") { StopRinging(); return; }
            if (id == "ring_snooze") { SnoozeFiveMinutes(); return; }

            if (id == "util_theme") { CycleTheme(); return; }
            if (id == "util_sound")
            {
                _soundEnabled = !_soundEnabled;
                if (!_soundEnabled) StopAudioOnly();
                else PlayBlip();
                SaveConfig();
                return;
            }
            if (id == "util_pin")
            {
                _alwaysOnTop = !_alwaysOnTop;
                this.TopMost = _alwaysOnTop;
                PlayBlip();
                SaveConfig();
                return;
            }
            if (id == "util_sway")
            {
                _swayEnabled = !_swayEnabled;
                if (!_swayEnabled)
                {
                    // Hold a stylish slight 3/4 3D angle when paused so the 3D thickness stays visible!
                    _manualYawOffset = -0.18f;
                    _manualPitchOffset = 0.06f;
                }
                else
                {
                    _manualYawOffset = 0f;
                    _manualPitchOffset = 0f;
                }
                PlayBlip();
                SaveConfig();
                return;
            }
            if (id == "util_scale")
            {
                _scale = (_scale == 2) ? 3 : 2;
                PlayBlip();
                ApplyScaleSize();
                SaveConfig();
                RenderAndPresentLayeredFrame();
                return;
            }
            if (id == "util_hide")
            {
                PlayBlip();
                this.Hide();
                if (_trayIcon != null)
                {
                    _trayIcon.ShowBalloonTip(2500, "小唯3D像素闹钟在后台守候中～", "点击右下角小猫钟图标随时唤出，到时间依然会准时弹通知哦！", ToolTipIcon.None);
                }
                return;
            }
            if (id == "util_close")
            {
                ExitApp();
                return;
            }

            if (id == "tab_clock") { _mode = ClockMode.Clock; PlayBlip(); return; }
            if (id == "tab_timer") { _mode = ClockMode.Timer; PlayBlip(); return; }
            if (id == "tab_alarm") { _mode = ClockMode.Alarm; PlayBlip(); return; }

            if (id == "c_pomo25") { PlayBlip(); StartQuickTimer(25 * 60, "25分钟番茄专注完成！起来活动一下吧～"); return; }
            if (id == "c_rest5") { PlayBlip(); StartQuickTimer(5 * 60, "5分钟小憩时间到啦～"); return; }
            if (id == "c_go_alarm") { PlayBlip(); _mode = ClockMode.Alarm; return; }

            if (id == "scr_left" && _mode == ClockMode.Timer && !_timerRunning) { AdjustTimerSeconds(sign * 3600); return; }
            if (id == "scr_mid" && _mode == ClockMode.Timer && !_timerRunning) { AdjustTimerSeconds(sign * 60); return; }
            if (id == "scr_right" && _mode == ClockMode.Timer && !_timerRunning) { AdjustTimerSeconds(sign); return; }

            if (id == "scr_left" && _mode == ClockMode.Alarm) { _alarmHour = (_alarmHour + sign + 24) % 24; PlayBlip(); SaveConfig(); return; }
            if ((id == "scr_mid" || id == "scr_right") && _mode == ClockMode.Alarm) { _alarmMinute = (_alarmMinute + sign + 60) % 60; PlayBlip(); SaveConfig(); return; }

            if (id == "scr_note")
            {
                if (_mode == ClockMode.Timer)
                {
                    using (PixelNoteDialog dlg = new PixelNoteDialog("编辑计时器提醒内容", "到时间后通知弹窗要显示什么提醒？", _timerNote, Theme))
                    {
                        if (dlg.ShowDialog(this) == DialogResult.OK)
                        {
                            _timerNote = string.IsNullOrEmpty(dlg.ResultText) ? "时间到啦，休息一下吧～" : dlg.ResultText;
                            SaveConfig();
                        }
                    }
                }
                else if (_mode == ClockMode.Alarm)
                {
                    using (PixelNoteDialog dlg = new PixelNoteDialog("编辑闹钟提醒内容", "闹钟到点后通知弹窗要显示什么提醒？", _alarmNote, Theme))
                    {
                        if (dlg.ShowDialog(this) == DialogResult.OK)
                        {
                            _alarmNote = string.IsNullOrEmpty(dlg.ResultText) ? "小唯叫你忙正事啦～" : dlg.ResultText;
                            SaveConfig();
                        }
                    }
                }
                return;
            }

            if (id == "t_add1") { AdjustTimerPreset(sign * 60); return; }
            if (id == "t_add5") { AdjustTimerPreset(sign * 300); return; }
            if (id == "t_add10") { AdjustTimerPreset(sign * 600); return; }
            if (id == "t_add25") { AdjustTimerPreset(sign * 1500); return; }
            if (id == "t_toggle") { ToggleTimerStartPause(); return; }
            if (id == "t_reset") { ResetTimer(); return; }

            if (id == "a_add1h") { _alarmHour = (_alarmHour + sign + 24) % 24; PlayBlip(); SaveConfig(); return; }
            if (id == "a_add10m") { _alarmMinute = (_alarmMinute + sign * 10 + 60) % 60; PlayBlip(); SaveConfig(); return; }
            if (id == "a_add1m") { _alarmMinute = (_alarmMinute + sign + 60) % 60; PlayBlip(); SaveConfig(); return; }
            if (id == "a_preset8") { _alarmHour = 8; _alarmMinute = 0; _alarmEnabled = true; PlayBlip(); SaveConfig(); return; }
            if (id == "a_toggle")
            {
                _alarmEnabled = !_alarmEnabled;
                _lastTriggeredAlarmKey = "";
                PlayBlip();
                SaveConfig();
                return;
            }
        }

        // ==================== AUDIO, TRAY, TIMERS & CONFIG ====================

        private void InitAudio()
        {
            try
            {
                _alarmWavStream = new MemoryStream(Generate8BitAlarmWav());
                _alarmPlayer = new SoundPlayer(_alarmWavStream);
                _alarmPlayer.Load();

                _clickWavStream = new MemoryStream(Generate8BitClickWav());
                _clickPlayer = new SoundPlayer(_clickWavStream);
                _clickPlayer.Load();
            }
            catch { }
        }

        private byte[] Generate8BitAlarmWav()
        {
            int sampleRate = 22050;
            double durationSec = 1.6;
            int totalSamples = (int)(sampleRate * durationSec);
            int[] freqs = new int[] { 1047, 0, 1319, 0, 1568, 0, 2093, 0, 0, 0, 1568, 0, 2093, 0, 0, 0 };
            int stepSamples = totalSamples / freqs.Length;

            short[] pcm = new short[totalSamples];
            for (int i = 0; i < totalSamples; i++)
            {
                int step = Math.Min(freqs.Length - 1, i / stepSamples);
                int freq = freqs[step];
                if (freq <= 0) { pcm[i] = 0; continue; }
                int posInStep = i % stepSamples;
                double env = 1.0;
                if (posInStep < 120) env = posInStep / 120.0;
                else if (posInStep > stepSamples - 300) env = Math.Max(0.0, (stepSamples - posInStep) / 300.0);

                double phase = ((i * (double)freq) / sampleRate) % 1.0;
                double wave = (phase < 0.25) ? 1.0 : -0.6;
                pcm[i] = (short)(wave * 7500 * env);
            }
            return EncodePcm16MonoWav(pcm, sampleRate);
        }

        private byte[] Generate8BitClickWav()
        {
            int sampleRate = 22050;
            int totalSamples = 450;
            short[] pcm = new short[totalSamples];
            for (int i = 0; i < totalSamples; i++)
            {
                double env = 1.0 - (i / (double)totalSamples);
                double phase = ((i * 1400.0) / sampleRate) % 1.0;
                pcm[i] = (short)(((phase < 0.5) ? 1 : -1) * 3200 * env);
            }
            return EncodePcm16MonoWav(pcm, sampleRate);
        }

        private byte[] EncodePcm16MonoWav(short[] pcm, int sampleRate)
        {
            using (MemoryStream ms = new MemoryStream())
            using (BinaryWriter bw = new BinaryWriter(ms))
            {
                int dataBytes = pcm.Length * 2;
                bw.Write(Encoding.ASCII.GetBytes("RIFF"));
                bw.Write(36 + dataBytes);
                bw.Write(Encoding.ASCII.GetBytes("WAVE"));
                bw.Write(Encoding.ASCII.GetBytes("fmt "));
                bw.Write(16);
                bw.Write((short)1);
                bw.Write((short)1);
                bw.Write(sampleRate);
                bw.Write(sampleRate * 2);
                bw.Write((short)2);
                bw.Write((short)16);
                bw.Write(Encoding.ASCII.GetBytes("data"));
                bw.Write(dataBytes);
                for (int i = 0; i < pcm.Length; i++) bw.Write(pcm[i]);
                return ms.ToArray();
            }
        }

        private void PlayBlip()
        {
            if (!_soundEnabled || _isRinging || _clickPlayer == null) return;
            try { _clickWavStream.Position = 0; _clickPlayer.Play(); } catch { }
        }

        private void InitTrayIcon()
        {
            _trayMenu = new ContextMenuStrip();
            _trayMenu.Items.Add("显示小唯3D像素闹钟", null, delegate { RestoreFromTray(); });
            _trayMenu.Items.Add("切换配色主题", null, delegate { CycleTheme(); });
            _trayMenu.Items.Add("开启/暂停 3D微晃", null, delegate { HandleZoneClick("util_sway", false); });
            _trayMenu.Items.Add("测试到点通知效果", null, delegate { TriggerAlert("测试通知成功！", "到时间后小唯就会这样提醒你哦喵～"); });
            _trayMenu.Items.Add("停止响铃", null, delegate { StopRinging(); });
            _trayMenu.Items.Add(new ToolStripSeparator());
            _trayMenu.Items.Add("退出程序", null, delegate { ExitApp(); });

            _trayIcon = new NotifyIcon();
            _trayIcon.Icon = _appIcon;
            _trayIcon.Text = "小唯3D像素闹钟";
            _trayIcon.Visible = true;
            _trayIcon.ContextMenuStrip = _trayMenu;
            _trayIcon.MouseClick += delegate(object s, MouseEventArgs e)
            {
                if (e.Button == MouseButtons.Left)
                {
                    if (_isRinging) StopRinging();
                    RestoreFromTray();
                }
            };
            _trayIcon.BalloonTipClicked += delegate
            {
                StopRinging();
                RestoreFromTray();
            };
        }

        private void RestoreFromTray()
        {
            this.Show();
            if (this.WindowState == FormWindowState.Minimized)
                this.WindowState = FormWindowState.Normal;
            this.Activate();
            RenderAndPresentLayeredFrame();
        }

        private void ExitApp()
        {
            StopRinging();
            SaveConfig();
            if (_trayIcon != null)
            {
                _trayIcon.Visible = false;
                _trayIcon.Dispose();
            }
            ReleaseDibSection();
            Application.Exit();
        }

        private void TriggerAlert(string title, string message)
        {
            _isRinging = true;
            _ringTitle = title;
            _ringMessage = message;
            _ringStartTime = DateTime.Now;

            if (_soundEnabled && _alarmPlayer != null)
            {
                try { _alarmWavStream.Position = 0; _alarmPlayer.PlayLooping(); } catch { }
            }

            if (_trayIcon != null)
            {
                try { _trayIcon.ShowBalloonTip(10000, "⏰ " + title, message, ToolTipIcon.None); } catch { }
            }

            CloseActiveToast();
            _activeToast = new PixelToastForm(
                title,
                message,
                Theme,
                delegate { StopRinging(); },
                delegate { SnoozeFiveMinutes(); }
            );
            _activeToast.ShowTopMostNoActivate();
        }

        private void StopAudioOnly()
        {
            if (_alarmPlayer != null) { try { _alarmPlayer.Stop(); } catch { } }
        }

        private void CloseActiveToast()
        {
            if (_activeToast != null)
            {
                try { _activeToast.Close(); _activeToast.Dispose(); } catch { }
                _activeToast = null;
            }
        }

        public void StopRinging()
        {
            if (!_isRinging) return;
            _isRinging = false;
            StopAudioOnly();
            CloseActiveToast();
            if (_timerRemainingSeconds == 0 && !_timerRunning)
                _timerRemainingSeconds = _timerSetSeconds;
        }

        private void SnoozeFiveMinutes()
        {
            string savedMsg = _ringMessage;
            StopRinging();
            _mode = ClockMode.Timer;
            _timerNote = string.IsNullOrEmpty(savedMsg) ? "贪睡 5 分钟结束啦～" : savedMsg;
            _timerSetSeconds = 300;
            _timerRemainingSeconds = 300;
            _timerTargetEnd = DateTime.Now.AddSeconds(300);
            _timerRunning = true;
        }

        private void CycleTheme()
        {
            _themeIndex = (_themeIndex + 1) % _themes.Count;
            _labelTexCache.Clear();
            PlayBlip();
            SaveConfig();
        }

        private void StartQuickTimer(int seconds, string note)
        {
            _mode = ClockMode.Timer;
            _timerSetSeconds = seconds;
            _timerRemainingSeconds = seconds;
            _timerNote = note;
            _timerTargetEnd = DateTime.Now.AddSeconds(seconds);
            _timerRunning = true;
        }

        private void AdjustTimerSeconds(int delta)
        {
            int next = Math.Max(0, Math.Min(99 * 3600 + 3599, _timerRemainingSeconds + delta));
            _timerRemainingSeconds = next;
            _timerSetSeconds = next;
            PlayBlip();
        }

        private void AdjustTimerPreset(int delta)
        {
            if (_timerRunning)
            {
                int nextRem = Math.Max(1, _timerRemainingSeconds + delta);
                _timerRemainingSeconds = nextRem;
                _timerTargetEnd = DateTime.Now.AddSeconds(nextRem);
            }
            else
            {
                int next = Math.Max(0, Math.Min(99 * 3600 + 3599, _timerRemainingSeconds + delta));
                _timerRemainingSeconds = next;
                _timerSetSeconds = next;
            }
            PlayBlip();
        }

        private void ToggleTimerStartPause()
        {
            PlayBlip();
            if (_timerRunning) _timerRunning = false;
            else
            {
                if (_timerRemainingSeconds <= 0)
                    _timerRemainingSeconds = (_timerSetSeconds > 0) ? _timerSetSeconds : 60;
                _timerTargetEnd = DateTime.Now.AddSeconds(_timerRemainingSeconds);
                _timerRunning = true;
            }
        }

        private void ResetTimer()
        {
            PlayBlip();
            _timerRunning = false;
            _timerRemainingSeconds = 0;
            _timerSetSeconds = 0;
        }

        // ==================== COLOR & CONFIG UTILITIES ====================

        private static Color ScaleColor(Color c, float k)
        {
            int r = Math.Max(0, Math.Min(255, (int)(c.R * k)));
            int g = Math.Max(0, Math.Min(255, (int)(c.G * k)));
            int b = Math.Max(0, Math.Min(255, (int)(c.B * k)));
            return Color.FromArgb(255, r, g, b);
        }

        private static Color Darken(Color c, float k) { return ScaleColor(c, k); }
        private static Color Brighten(Color c, float k) { return ScaleColor(c, k); }

        private static int DarkenInt(int argb, float k)
        {
            int a = (argb >> 24) & 0xFF;
            int r = Math.Max(0, Math.Min(255, (int)(((argb >> 16) & 0xFF) * k)));
            int g = Math.Max(0, Math.Min(255, (int)(((argb >> 8) & 0xFF) * k)));
            int b = Math.Max(0, Math.Min(255, (int)((argb & 0xFF) * k)));
            return (a << 24) | (r << 16) | (g << 8) | b;
        }

        private static int BrightenInt(int argb, float k) { return DarkenInt(argb, k); }

        private static string FormatHMS(int totalSec)
        {
            int h = totalSec / 3600;
            int m = (totalSec % 3600) / 60;
            int s = totalSec % 60;
            if (h > 0) return string.Format("{0:D2}:{1:D2}:{2:D2}", h, m, s);
            return string.Format("{0:D2}:{1:D2}", m, s);
        }

        private static string GetGreetingLine(DateTime now)
        {
            int h = now.Hour;
            if (h < 5) return "夜深啦 · 早点休息哦喵";
            if (h < 11) return "早安呀 · 元气满满的一天";
            if (h < 14) return "午安呀 · 记得按时吃饭喵";
            if (h < 19) return "下午好 · 喝口水放松眼睛";
            return "晚上好 · 小唯陪你守时喵";
        }

        private string GetAlarmCountdownText(DateTime now)
        {
            if (!_alarmEnabled) return "闹钟未开启";
            DateTime target = new DateTime(now.Year, now.Month, now.Day, _alarmHour, _alarmMinute, 0);
            if (target <= now) target = target.AddDays(1);
            TimeSpan diff = target - now;
            return string.Format("{0}小时{1}分后响", (int)diff.TotalHours, diff.Minutes);
        }

        private string GetConfigPath()
        {
            string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "XiaoweiPixelClock");
            return Path.Combine(dir, "config.ini");
        }

        private void LoadConfig()
        {
            try
            {
                string path = GetConfigPath();
                if (!File.Exists(path)) return;
                string[] lines = File.ReadAllLines(path, Encoding.UTF8);
                for (int i = 0; i < lines.Length; i++)
                {
                    int eq = lines[i].IndexOf('=');
                    if (eq <= 0) continue;
                    string k = lines[i].Substring(0, eq).Trim();
                    string v = lines[i].Substring(eq + 1).Trim();
                    int iv;
                    if (k == "theme" && int.TryParse(v, out iv)) _themeIndex = Math.Abs(iv) % _themes.Count;
                    else if (k == "scale" && int.TryParse(v, out iv) && iv >= 2 && iv <= 3) _scale = iv;
                    else if (k == "topmost") _alwaysOnTop = (v == "1");
                    else if (k == "sound") _soundEnabled = (v == "1");
                    else if (k == "sway") _swayEnabled = (v == "1");
                    else if (k == "alarm_h" && int.TryParse(v, out iv)) _alarmHour = Math.Max(0, Math.Min(23, iv));
                    else if (k == "alarm_m" && int.TryParse(v, out iv)) _alarmMinute = Math.Max(0, Math.Min(59, iv));
                    else if (k == "alarm_on") _alarmEnabled = (v == "1");
                    else if (k == "alarm_note" && v.Length > 0) _alarmNote = v;
                    else if (k == "timer_note" && v.Length > 0) _timerNote = v;
                }
            }
            catch { }
        }

        private void SaveConfig()
        {
            if (_previewMode) return;
            try
            {
                string path = GetConfigPath();
                string dir = Path.GetDirectoryName(path);
                if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
                StringBuilder sb = new StringBuilder();
                sb.AppendLine("theme=" + _themeIndex);
                sb.AppendLine("scale=" + _scale);
                sb.AppendLine("topmost=" + (_alwaysOnTop ? "1" : "0"));
                sb.AppendLine("sound=" + (_soundEnabled ? "1" : "0"));
                sb.AppendLine("sway=" + (_swayEnabled ? "1" : "0"));
                sb.AppendLine("alarm_h=" + _alarmHour);
                sb.AppendLine("alarm_m=" + _alarmMinute);
                sb.AppendLine("alarm_on=" + (_alarmEnabled ? "1" : "0"));
                sb.AppendLine("alarm_note=" + _alarmNote);
                sb.AppendLine("timer_note=" + _timerNote);
                File.WriteAllText(path, sb.ToString(), Encoding.UTF8);
            }
            catch { }
        }

        // Export 4-panel 3D multi-angle preview sheet for visual inspection!
        public void ExportPreviewSheet(string outPngPath)
        {
            int s = 2;
            int pad = 16;
            int w = LW * s;
            int h = LH * s;

            using (Bitmap sheet = new Bitmap(w * 2 + pad * 3, h * 2 + pad * 3, PixelFormat.Format32bppArgb))
            using (Graphics g = Graphics.FromImage(sheet))
            {
                g.Clear(Color.FromArgb(234, 237, 245));
                g.InterpolationMode = InterpolationMode.NearestNeighbor;
                g.PixelOffsetMode = PixelOffsetMode.Half;

                // 1. Starlight swaying Left (-15 deg yaw, +10 deg pitch) -> exposes thick right 3D side, waist band & louvers!
                _themeIndex = 0; _labelTexCache.Clear();
                _mode = ClockMode.Clock; _isRinging = false;
                _curYaw = -0.26f; _curPitch = 0.18f; _curRoll = 0f; _bobY = 0f;
                using (Bitmap f1 = RenderPreviewBitmap())
                    g.DrawImage(f1, new Rectangle(pad, pad, w, h));

                // 2. Retro DMG swaying Right (+15 deg yaw, +10 deg pitch) -> exposes thick left 3D side & protruding keycaps!
                _themeIndex = 1; _labelTexCache.Clear();
                _mode = ClockMode.Timer; _timerRunning = true; _timerRemainingSeconds = 1498;
                _curYaw = 0.26f; _curPitch = 0.18f; _curRoll = 0f; _bobY = 0f;
                using (Bitmap f2 = RenderPreviewBitmap())
                    g.DrawImage(f2, new Rectangle(pad * 2 + w, pad, w, h));

                // 3. Cyber Amber 3/4 view (-18 deg yaw, +12 deg pitch) -> Alarm mode
                _themeIndex = 2; _labelTexCache.Clear();
                _mode = ClockMode.Alarm; _timerRunning = false; _alarmEnabled = true; _alarmHour = 7; _alarmMinute = 30;
                _curYaw = -0.31f; _curPitch = 0.21f; _curRoll = 0f; _bobY = 0f;
                using (Bitmap f3 = RenderPreviewBitmap())
                    g.DrawImage(f3, new Rectangle(pad, pad * 2 + h, w, h));

                // 4. Starlight Ringing 3D Shake (+14 deg yaw, tilted roll!)
                _themeIndex = 0; _labelTexCache.Clear();
                _isRinging = true; _ringTitle = "计时结束啦！"; _ringMessage = "25分钟番茄专注完成！起来活动一下吧～";
                _curYaw = 0.24f; _curPitch = 0.17f; _curRoll = -0.05f; _bobY = -2f;
                using (Bitmap f4 = RenderPreviewBitmap())
                    g.DrawImage(f4, new Rectangle(pad * 2 + w, pad * 2 + h, w, h));

                sheet.Save(outPngPath, ImageFormat.Png);
            }
        }

        private Bitmap RenderPreviewBitmap()
        {
            Render3DLogicalFrame();
            Bitmap bmp = new Bitmap(LW, LH, PixelFormat.Format32bppArgb);
            BitmapData bd = bmp.LockBits(new Rectangle(0, 0, LW, LH), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
            try
            {
                Marshal.Copy(_postBuf, 0, bd.Scan0, LW * LH);
            }
            finally
            {
                bmp.UnlockBits(bd);
            }
            return bmp;
        }

        // Export a seamless 28-frame animated 3D pixel sway GIF89a for README showcase!
        public void ExportAnimatedGif(string outGifPath)
        {
            int scale = 2;
            int outW = LW * scale;
            int outH = LH * scale;
            int totalFrames = 28;
            Color bgCard = Color.FromArgb(255, 236, 238, 248);

            List<int[]> rawFrames = new List<int[]>();
            Dictionary<int, byte> paletteMap = new Dictionary<int, byte>();
            List<Color> paletteList = new List<Color>();
            paletteMap[bgCard.ToArgb()] = 0;
            paletteList.Add(bgCard);

            _themeIndex = 0;
            _labelTexCache.Clear();
            _mode = ClockMode.Clock;
            _isRinging = false;

            for (int f = 0; f < totalFrames; f++)
            {
                double ang = (f * 2.0 * Math.PI) / totalFrames;
                _animTick = (f == 13 || f == 14) ? 0 : 10; // Cute cat eye blink mid-cycle!
                _curYaw = (float)(Math.Sin(ang) * 0.255);
                _curPitch = 0.165f + (float)(Math.Cos(ang) * 0.05);
                _curRoll = 0f;
                _bobY = (float)(Math.Sin(ang * 2.0) * 1.4);

                Render3DLogicalFrame();

                int[] scaled = new int[outW * outH];
                for (int y = 0; y < LH; y++)
                {
                    for (int x = 0; x < LW; x++)
                    {
                        uint argb = (uint)_postBuf[y * LW + x];
                        uint a = (argb >> 24) & 0xFF;
                        int finalRgb;
                        if (a == 0)
                        {
                            finalRgb = bgCard.ToArgb();
                        }
                        else if (a == 255)
                        {
                            finalRgb = (int)(argb | 0xFF000000);
                        }
                        else
                        {
                            // Quantize drop shadow alpha cleanly against bgCard
                            int r = (int)((((argb >> 16) & 0xFF) * a + bgCard.R * (255 - a)) / 255);
                            int g = (int)((((argb >> 8) & 0xFF) * a + bgCard.G * (255 - a)) / 255);
                            int b = (int)(((argb & 0xFF) * a + bgCard.B * (255 - a)) / 255);
                            finalRgb = Color.FromArgb(255, r, g, b).ToArgb();
                        }

                        if (!paletteMap.ContainsKey(finalRgb) && paletteList.Count < 256)
                        {
                            paletteMap[finalRgb] = (byte)paletteList.Count;
                            paletteList.Add(Color.FromArgb(finalRgb));
                        }

                        int dy = y * scale;
                        int dx = x * scale;
                        for (int sy = 0; sy < scale; sy++)
                            for (int sx = 0; sx < scale; sx++)
                                scaled[(dy + sy) * outW + (dx + sx)] = finalRgb;
                    }
                }
                rawFrames.Add(scaled);
            }

            using (FileStream fs = new FileStream(outGifPath, FileMode.Create, FileAccess.Write))
            using (BinaryWriter bw = new BinaryWriter(fs))
            {
                // GIF89a Header & Logical Screen Descriptor
                bw.Write(Encoding.ASCII.GetBytes("GIF89a"));
                bw.Write((ushort)outW);
                bw.Write((ushort)outH);
                bw.Write((byte)0xF7); // Global Color Table (256 colors)
                bw.Write((byte)0);
                bw.Write((byte)0);

                // 256-entry Global Color Table
                for (int i = 0; i < 256; i++)
                {
                    Color c = (i < paletteList.Count) ? paletteList[i] : Color.Black;
                    bw.Write(c.R);
                    bw.Write(c.G);
                    bw.Write(c.B);
                }

                // Netscape 2.0 Infinite Loop Extension
                bw.Write(new byte[] { 0x21, 0xFF, 0x0B });
                bw.Write(Encoding.ASCII.GetBytes("NETSCAPE2.0"));
                bw.Write(new byte[] { 0x03, 0x01, 0x00, 0x00, 0x00 });

                byte[] indexedPixels = new byte[outW * outH];
                for (int f = 0; f < rawFrames.Count; f++)
                {
                    int[] frame = rawFrames[f];
                    for (int i = 0; i < frame.Length; i++)
                    {
                        byte idx;
                        if (!paletteMap.TryGetValue(frame[i], out idx)) idx = 0;
                        indexedPixels[i] = idx;
                    }

                    // Graphic Control Extension (70ms delay = ~14.3 FPS smooth pixel animation)
                    bw.Write(new byte[] { 0x21, 0xF9, 0x04, 0x04 });
                    bw.Write((ushort)7);
                    bw.Write((byte)0);
                    bw.Write((byte)0);

                    // Image Descriptor
                    bw.Write((byte)0x2C);
                    bw.Write((ushort)0);
                    bw.Write((ushort)0);
                    bw.Write((ushort)outW);
                    bw.Write((ushort)outH);
                    bw.Write((byte)0x00);

                    // LZW Minimum Code Size = 8
                    bw.Write((byte)8);
                    WriteGifLzwSubBlocks(bw, indexedPixels);
                }

                bw.Write((byte)0x3B); // GIF Trailer
            }
        }

        private static void WriteGifLzwSubBlocks(BinaryWriter bw, byte[] pixels)
        {
            const int clearCode = 256;
            const int endCode = 257;
            int codeSize = 9;
            int nextCode = 258;
            Dictionary<int, int> dict = new Dictionary<int, int>(4096);

            List<byte> subBlock = new List<byte>(256);
            int bitBuf = 0;
            int bitCount = 0;

            Action<int, int> emitCode = delegate(int code, int bits)
            {
                bitBuf |= (code << bitCount);
                bitCount += bits;
                while (bitCount >= 8)
                {
                    subBlock.Add((byte)(bitBuf & 0xFF));
                    bitBuf >>= 8;
                    bitCount -= 8;
                    if (subBlock.Count == 255)
                    {
                        bw.Write((byte)255);
                        bw.Write(subBlock.ToArray());
                        subBlock.Clear();
                    }
                }
            };

            emitCode(clearCode, codeSize);
            if (pixels.Length > 0)
            {
                int prefix = pixels[0];
                for (int i = 1; i < pixels.Length; i++)
                {
                    int k = pixels[i];
                    int key = (prefix << 8) | k;
                    int hit;
                    if (dict.TryGetValue(key, out hit))
                    {
                        prefix = hit;
                    }
                    else
                    {
                        emitCode(prefix, codeSize);
                        if (nextCode < 4096)
                        {
                            dict[key] = nextCode++;
                            if (nextCode > (1 << codeSize) && codeSize < 12)
                            {
                                codeSize++;
                            }
                        }
                        else
                        {
                            emitCode(clearCode, codeSize);
                            dict.Clear();
                            codeSize = 9;
                            nextCode = 258;
                        }
                        prefix = k;
                    }
                }
                emitCode(prefix, codeSize);
            }
            emitCode(endCode, codeSize);

            if (bitCount > 0)
            {
                subBlock.Add((byte)(bitBuf & 0xFF));
            }
            if (subBlock.Count > 0)
            {
                bw.Write((byte)subBlock.Count);
                bw.Write(subBlock.ToArray());
            }
            bw.Write((byte)0x00); // Block Terminator
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                if (_mainLoop != null) _mainLoop.Dispose();
                if (_lcdBgBmp != null) _lcdBgBmp.Dispose();
                if (_lcdFgBmp != null) _lcdFgBmp.Dispose();
                if (_cnPixelFont != null) _cnPixelFont.Dispose();
            }
            ReleaseDibSection();
            base.Dispose(disposing);
        }

        private static Icon BuildRuntimePixelIcon()
        {
            string[] grid = new string[]
            {
                "..PP........PP..",
                ".PMLP......PLMP.",
                ".PMMLP....PLMMP.",
                ".PBBBBBBBBBBBBP.",
                "PBBBBBBYYBBBBBBP",
                "PBDDDDDDDDDDDDBP",
                "PBDDG..GG.GGDDBP",
                "PBDDG.Y..YG.GDBP",
                "PBDDG..GG.GGDDBP",
                "PBDDG.G...G.GDBP",
                "PBDDG..GG.GGDDBP",
                "PBDDDDDDDDDDDDBP",
                "PBBBBCCBBMMBBBBP",
                ".PBBBBBBBBBBBBP.",
                "..PYYP....PYYP..",
                "................"
            };
            using (Bitmap raw = new Bitmap(16, 16, PixelFormat.Format32bppArgb))
            {
                for (int y = 0; y < 16; y++)
                {
                    for (int x = 0; x < 16; x++)
                    {
                        Color col = Color.Transparent;
                        switch (grid[y][x])
                        {
                            case 'P': col = Color.FromArgb(255, 36, 30, 66); break;
                            case 'B': col = Color.FromArgb(255, 98, 84, 178); break;
                            case 'L': col = Color.FromArgb(255, 140, 126, 220); break;
                            case 'M': col = Color.FromArgb(255, 244, 114, 182); break;
                            case 'Y': col = Color.FromArgb(255, 251, 191, 36); break;
                            case 'D': col = Color.FromArgb(255, 22, 20, 42); break;
                            case 'G': col = Color.FromArgb(255, 110, 231, 183); break;
                            case 'C': col = Color.FromArgb(255, 125, 211, 252); break;
                        }
                        raw.SetPixel(x, y, col);
                    }
                }
                using (Bitmap bmp32 = new Bitmap(32, 32, PixelFormat.Format32bppArgb))
                {
                    using (Graphics g = Graphics.FromImage(bmp32))
                    {
                        g.InterpolationMode = InterpolationMode.NearestNeighbor;
                        g.PixelOffsetMode = PixelOffsetMode.Half;
                        g.DrawImage(raw, new Rectangle(0, 0, 32, 32));
                    }
                    return Icon.FromHandle(bmp32.GetHicon());
                }
            }
        }

        private static void DrawBitmapText3x5(Bitmap bmp, string text, int startX, int startY, Color color)
        {
            if (string.IsNullOrEmpty(text)) return;
            int cx = startX;
            string up = text.ToUpperInvariant();
            for (int i = 0; i < up.Length; i++)
            {
                char ch = up[i];
                if (ch == ' ') { cx += 3; continue; }
                string[] glyph;
                if (!Font3x5.TryGetValue(ch, out glyph)) { cx += 3; continue; }
                int gw = glyph[0].Length;
                for (int y = 0; y < glyph.Length; y++)
                {
                    for (int x = 0; x < gw; x++)
                    {
                        if (glyph[y][x] == '#')
                        {
                            int px = cx + x;
                            int py = startY + y;
                            if (px >= 0 && px < bmp.Width && py >= 0 && py < bmp.Height)
                                bmp.SetPixel(px, py, color);
                        }
                    }
                }
                cx += gw + 1;
            }
        }

        private static Dictionary<char, string[]> BuildFont3x5()
        {
            Dictionary<char, string[]> d = new Dictionary<char, string[]>();
            d['0'] = new string[] { "###", "#.#", "#.#", "#.#", "###" };
            d['1'] = new string[] { ".#.", "##.", ".#.", ".#.", "###" };
            d['2'] = new string[] { "###", "..#", "###", "#..", "###" };
            d['3'] = new string[] { "###", "..#", "###", "..#", "###" };
            d['4'] = new string[] { "#.#", "#.#", "###", "..#", "..#" };
            d['5'] = new string[] { "###", "#..", "###", "..#", "###" };
            d['6'] = new string[] { "###", "#..", "###", "#.#", "###" };
            d['7'] = new string[] { "###", "..#", "..#", ".#.", ".#." };
            d['8'] = new string[] { "###", "#.#", "###", "#.#", "###" };
            d['9'] = new string[] { "###", "#.#", "###", "..#", "###" };
            d['A'] = new string[] { ".#.", "#.#", "###", "#.#", "#.#" };
            d['B'] = new string[] { "##.", "#.#", "##.", "#.#", "##." };
            d['C'] = new string[] { "###", "#..", "#..", "#..", "###" };
            d['D'] = new string[] { "##.", "#.#", "#.#", "#.#", "##." };
            d['E'] = new string[] { "###", "#..", "##.", "#..", "###" };
            d['F'] = new string[] { "###", "#..", "##.", "#..", "#.." };
            d['G'] = new string[] { "###", "#..", "#.#", "#.#", "###" };
            d['H'] = new string[] { "#.#", "#.#", "###", "#.#", "#.#" };
            d['I'] = new string[] { "###", ".#.", ".#.", ".#.", "###" };
            d['J'] = new string[] { "..#", "..#", "..#", "#.#", "###" };
            d['K'] = new string[] { "#.#", "#.#", "##.", "#.#", "#.#" };
            d['L'] = new string[] { "#..", "#..", "#..", "#..", "###" };
            d['M'] = new string[] { "#...#", "##.##", "#.#.#", "#...#", "#...#" };
            d['N'] = new string[] { "#..#", "##.#", "#.##", "#..#", "#..#" };
            d['O'] = new string[] { "###", "#.#", "#.#", "#.#", "###" };
            d['P'] = new string[] { "###", "#.#", "###", "#..", "#.." };
            d['Q'] = new string[] { "###", "#.#", "#.#", "###", "..#" };
            d['R'] = new string[] { "##.", "#.#", "##.", "#.#", "#.#" };
            d['S'] = new string[] { "###", "#..", "###", "..#", "###" };
            d['T'] = new string[] { "###", ".#.", ".#.", ".#.", ".#." };
            d['U'] = new string[] { "#.#", "#.#", "#.#", "#.#", "###" };
            d['V'] = new string[] { "#.#", "#.#", "#.#", ".#.", ".#." };
            d['W'] = new string[] { "#...#", "#...#", "#.#.#", "##.##", "#...#" };
            d['X'] = new string[] { "#.#", "#.#", ".#.", "#.#", "#.#" };
            d['Y'] = new string[] { "#.#", "#.#", ".#.", ".#.", ".#." };
            d['Z'] = new string[] { "###", "..#", ".#.", "#..", "###" };
            d['-'] = new string[] { "...", "...", "###", "...", "..." };
            d[':'] = new string[] { ".", "#", ".", "#", "." };
            d['.'] = new string[] { ".", ".", ".", ".", "#" };
            d['·'] = new string[] { ".", ".", "#", ".", "." };
            d['!'] = new string[] { "#", "#", "#", ".", "#" };
            d['['] = new string[] { "##", "#.", "#.", "#.", "##" };
            d[']'] = new string[] { "##", ".#", ".#", ".#", "##" };
            return d;
        }
    }
}
