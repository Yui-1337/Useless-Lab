using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;

class IconGen
{
    static void Main(string[] args)
    {
        string outPath = args.Length > 0 ? args[0] : "icon.ico";
        using (Bitmap bmp32 = DrawPixelIcon(32))
        using (Bitmap bmp16 = DrawPixelIcon(16))
        using (Bitmap bmp48 = DrawPixelIcon(48))
        using (Bitmap bmp64 = DrawPixelIcon(64))
        {
            SaveMultiIcon(outPath, new Bitmap[] { bmp16, bmp32, bmp48, bmp64 });
        }
        Console.WriteLine("Generated icon: " + outPath);
    }

    // Draw a 16x16 logical pixel cat-ear digital alarm clock, scaled cleanly
    static Bitmap DrawPixelIcon(int targetSize)
    {
        // 16x16 pixel art grid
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

        Bitmap raw = new Bitmap(16, 16, PixelFormat.Format32bppArgb);
        for (int y = 0; y < 16; y++)
        {
            for (int x = 0; x < 16; x++)
            {
                char c = grid[y][x];
                Color col = Color.Transparent;
                switch (c)
                {
                    case 'P': col = Color.FromArgb(255, 36, 30, 66); break;    // Dark outline
                    case 'B': col = Color.FromArgb(255, 98, 84, 178); break;   // Blue-purple shell
                    case 'L': col = Color.FromArgb(255, 140, 126, 220); break; // Highlight
                    case 'M': col = Color.FromArgb(255, 244, 114, 182); break; // Pink inner ear / button
                    case 'Y': col = Color.FromArgb(255, 251, 191, 36); break;  // Gold star / feet / colon
                    case 'D': col = Color.FromArgb(255, 22, 20, 42); break;    // Dark LCD screen
                    case 'G': col = Color.FromArgb(255, 110, 231, 183); break; // Glowing pixel digits (12:0)
                    case 'C': col = Color.FromArgb(255, 125, 211, 252); break; // Cyan button
                }
                raw.SetPixel(x, y, col);
            }
        }

        if (targetSize == 16) return raw;
        Bitmap scaled = new Bitmap(targetSize, targetSize, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(scaled))
        {
            g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.NearestNeighbor;
            g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.Half;
            g.Clear(Color.Transparent);
            g.DrawImage(raw, new Rectangle(0, 0, targetSize, targetSize));
        }
        raw.Dispose();
        return scaled;
    }

    static void SaveMultiIcon(string path, Bitmap[] images)
    {
        byte[][] pngData = new byte[images.Length][];
        for (int i = 0; i < images.Length; i++)
        {
            using (MemoryStream ms = new MemoryStream())
            {
                images[i].Save(ms, ImageFormat.Png);
                pngData[i] = ms.ToArray();
            }
        }

        using (FileStream fs = new FileStream(path, FileMode.Create, FileAccess.Write))
        using (BinaryWriter bw = new BinaryWriter(fs))
        {
            bw.Write((short)0); // Reserved
            bw.Write((short)1); // Type: 1 = ICO
            bw.Write((short)images.Length);

            int offset = 6 + (16 * images.Length);
            for (int i = 0; i < images.Length; i++)
            {
                int w = images[i].Width >= 256 ? 0 : images[i].Width;
                int h = images[i].Height >= 256 ? 0 : images[i].Height;
                bw.Write((byte)w);
                bw.Write((byte)h);
                bw.Write((byte)0); // Palette
                bw.Write((byte)0); // Reserved
                bw.Write((short)1); // Color planes
                bw.Write((short)32); // Bits per pixel
                bw.Write(pngData[i].Length);
                bw.Write(offset);
                offset += pngData[i].Length;
            }

            for (int i = 0; i < images.Length; i++)
            {
                bw.Write(pngData[i]);
            }
        }
    }
}
