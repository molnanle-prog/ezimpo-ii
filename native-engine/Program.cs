
using System;
using System.IO;
using System.Text.Json;
using System.Collections.Generic;
using System.Linq;
using PdfSharp.Pdf;
using PdfSharp.Pdf.IO;
using PdfSharp.Drawing;
using PdfSharp.Drawing.Pdf;
using PdfSharp.Fonts;

namespace EzImpoEngine
{
    // 폰트 리졸버 (변경 없음)
    public class EzImpoFontResolver : IFontResolver
    {
        private readonly Dictionary<string, string> _fontPaths;
        private readonly string _firstAvailableFontName;

        public EzImpoFontResolver(Dictionary<string, string> fontPaths)
        {
            _fontPaths = new Dictionary<string, string>();
            foreach (var kvp in fontPaths)
            {
                _fontPaths[kvp.Key.ToLowerInvariant()] = kvp.Value;
                if (string.IsNullOrEmpty(_firstAvailableFontName) && File.Exists(kvp.Value))
                {
                    _firstAvailableFontName = kvp.Key; 
                }
            }
        }

        public string DefaultFontName => "Arial"; 

        public FontResolverInfo ResolveTypeface(string familyName, bool isBold, bool isItalic)
        {
            string key = familyName.ToLowerInvariant();
            if (isBold && _fontPaths.ContainsKey(key + "_bold")) return new FontResolverInfo(key + "_bold");
            if (_fontPaths.ContainsKey(key)) return new FontResolverInfo(key); 
            if (!string.IsNullOrEmpty(_firstAvailableFontName)) return new FontResolverInfo(_firstAvailableFontName.ToLowerInvariant());
            return PlatformFontResolver.ResolveTypeface("Arial", isBold, isItalic);
        }

        public byte[] GetFont(string faceName)
        {
            if (_fontPaths.TryGetValue(faceName.ToLowerInvariant(), out string filePath))
            {
                if (File.Exists(filePath)) return File.ReadAllBytes(filePath);
            }
            return null;
        }
    }

    public class JobTicket
    {
        public string inputPath { get; set; } = "";
        public string outputPath { get; set; } = "";

        // [SECURITY] License Path Property
        private string _licensePath = "";
        public string licensePath { 
            get => _licensePath; 
            set => _licensePath = value; 
        }

        public int contentRotation { get; set; } = 0;
        public string impositionMode { get; set; } = "";
        public bool autoRotate { get; set; } = true;
        public bool rotatePage1 { get; set; } = false;
        public Dictionary<string, string> fonts { get; set; } = new(); 
        public List<SheetData> sheets { get; set; } = new();
    }

    public class SheetData
    {
        public double paperWidth { get; set; }
        public double paperHeight { get; set; }
        public List<ItemData> items { get; set; } = new();
        public List<MarkData> marks { get; set; } = new();
        public List<TextData> texts { get; set; } = new();
    }

    public class ItemData
    {
        public int sourcePageIndex { get; set; }
        public double x { get; set; }
        public double y { get; set; }
        public double width { get; set; }
        public double height { get; set; }
        public int rotation { get; set; }
        public ClipData? clip { get; set; }
        public bool isTwoPageItem { get; set; } = false; 
        public bool stretch { get; set; } = false; // [NEW] 강제 스트레치 여부
    }

    public class ClipData
    {
        public double x { get; set; }
        public double y { get; set; }
        public double width { get; set; }
        public double height { get; set; }
    }

    public class MarkData
    {
        public string type { get; set; } = "Line";
        public double x1 { get; set; }
        public double y1 { get; set; }
        public double x2 { get; set; }
        // [NEW] Box 기반 그리기시 가로세로 데이터
        public double? width { get; set; }
        public double? height { get; set; }
        public double y2 { get; set; }
        public double thickness { get; set; } = 0.5;
        public CmykColor color { get; set; } = new CmykColor { c = 0, m = 0, y = 0, k = 100 }; // [NEW] 커스텀 테두리 색상
    }

    public class TextData
    {
        public string content { get; set; } = "";
        public double x { get; set; }
        public double y { get; set; }
        public double fontSize { get; set; }
        public string fontFamily { get; set; } = "Arial";
        public bool isBold { get; set; }
        public CmykColor color { get; set; } = new CmykColor();
        public int rotation { get; set; }
        public string align { get; set; } = "C";
        public double opacity { get; set; } = 1.0;
    }

    public class CmykColor
    {
        public double c { get; set; }
        public double m { get; set; }
        public double y { get; set; }
        public double k { get; set; }
    }

    class Program
    {
        static async System.Threading.Tasks.Task Main(string[] args)
        {
            if (args.Length == 0) return;

            if (args[0] == "--license-manager")
            {
                await LicenseManager.HandleCommand(args);
                return;
            }

            string ticketPath = args[0];
            if (!File.Exists(ticketPath)) return;

            try
            {
                string jsonString = File.ReadAllText(ticketPath);
                var job = JsonSerializer.Deserialize<JobTicket>(jsonString);
                
                if (job != null)
                {
                    // [SECURITY] 오프라인 라이선스 검증 (실패 시 강제 워터마크 적용)
                    bool isLicensed = !string.IsNullOrEmpty(job.licensePath) && LicenseManager.VerifyLicenseInternal(job.licensePath);
                    

                    if (job.fonts != null && job.fonts.Count > 0)
                        GlobalFontSettings.FontResolver = new EzImpoFontResolver(job.fonts);
                    
                    ProcessJob(job, isLicensed);
                }
            }
            catch (Exception ex)
            {
                var errObj = new { status = "error", message = ex.Message };
                Console.WriteLine(JsonSerializer.Serialize(errObj));
                Environment.Exit(1);
            }
        }

        static void ProcessJob(JobTicket job, bool isLicensed)
        {
            if (!File.Exists(job.inputPath)) throw new FileNotFoundException($"Input PDF not found: {job.inputPath}");
            
            // 회전 정보를 읽기 위한 원본 문서 (Import 모드)
            // flatten-pdf를 거쳤다면 Rotate는 0일 것입니다.
            using (PdfDocument srcDocInfo = PdfReader.Open(job.inputPath, PdfDocumentOpenMode.Import))
            {
                // 그리기를 위한 폼 객체 (Dispose 처리를 통해 메모리 릭 방지)
                using (var srcForm = XPdfForm.FromFile(job.inputPath))
                using (PdfDocument destDoc = new PdfDocument())
                {
                    int totalSrcPages = srcForm.PageCount;
                    int sheetCounter = 0;

                    foreach (var sheetData in job.sheets)
                    {
                        sheetCounter++;
                        PdfPage page = destDoc.AddPage();
                        page.Width = XUnit.FromMillimeter(sheetData.paperWidth);
                        page.Height = XUnit.FromMillimeter(sheetData.paperHeight);

                        using (XGraphics gfx = XGraphics.FromPdfPage(page))
                        {
                            gfx.SmoothingMode = PdfSharp.Drawing.XSmoothingMode.HighQuality;

                            foreach (var item in sheetData.items)
                            {
                                if (item.sourcePageIndex < 0 || item.sourcePageIndex >= totalSrcPages) continue;
                                
                                srcForm.PageNumber = item.sourcePageIndex + 1;

                                // [SIMPLIFIED] 입력 PDF는 이미 정규화(Flatten)됨. Rotate=0 보장.
                                int basePageRotation = 0;

                                // 2. 원본 데이터(Raw Data)의 물리적 크기
                                double rawW = srcForm.PointWidth;
                                double rawH = srcForm.PointHeight;

                                // 3. 자동 회전 각도 계산 (Auto Rotate)
                                int autoCorrectionAngle = 0;
                                if (job.autoRotate && !item.isTwoPageItem)
                                {
                                    // [SIMPLIFIED] 입력을 이미 0도로 정규화했으므로 물리적 크기가 곧 시각적 크기임
                                    bool isImgLandscape = rawW > rawH;
                                    bool isSlotLandscape = item.width > item.height;
                                    
                                    if (isImgLandscape != isSlotLandscape) autoCorrectionAngle = 90; 
                                }

                                // 4. 최종 회전각 계산
                                // [IMPORTANT] 프론트엔드(pdf.js)는 CW 각도를 사용하지만 PdfSharp은 CCW 또는 렌더링 엔진에 따라 다를 수 있음.
                                // 현재 프론트엔드 계산 결과는 이미 시각적 최종 상태이므로 이를 보존하되, 
                                // 원본 메타데이터(basePageRotation)가 그리기 시점에 미치는 영향을 상쇄해야 함.
                                // [SIMPLIFIED] basePageRotation을 제외하고 사용자 회전값만 적용
                            int totalRotation = (autoCorrectionAngle + job.contentRotation + item.rotation) % 360;
                                if (totalRotation < 0) totalRotation += 360;

                                // 5. 그리기 영역 (Center Pivot Strategy)
                                XRect targetSlot = new XRect(
                                    XUnit.FromMillimeter(item.x).Point,
                                    XUnit.FromMillimeter(item.y).Point,
                                    XUnit.FromMillimeter(item.width).Point,
                                    XUnit.FromMillimeter(item.height).Point
                                );

                                var state = gfx.Save();

                                // A. 클리핑
                                if (item.clip != null && item.clip.width > 0.1)
                                {
                                    gfx.IntersectClip(new XRect(
                                        XUnit.FromMillimeter(item.clip.x).Point,
                                        XUnit.FromMillimeter(item.clip.y).Point,
                                        XUnit.FromMillimeter(item.clip.width).Point,
                                        XUnit.FromMillimeter(item.clip.height).Point
                                    ));
                                }
                                else
                                {
                                    gfx.IntersectClip(targetSlot);
                                }

                                // B. 좌표계 이동 (슬롯의 정중앙으로)
                                gfx.TranslateTransform(targetSlot.Center.X, targetSlot.Center.Y);

                                // C. 회전 적용
                                if (totalRotation != 0)
                                {
                                    gfx.RotateTransform(totalRotation);
                                }

                                // D. 스케일(Fit) 계산
                                // [FIX] Double-Swap 제거: 프론트엔드에서 보낸 item.width/height는 이미 회전이 반영된 '슬롯'의 크기임.
                                // 회전된 좌표계에서의 '이미지'가 들어갈 수 있는 물리적 공간(activeSlot)을 계산.
                                double activeSlotW = targetSlot.Width;
                                double activeSlotH = targetSlot.Height;

                                if (totalRotation == 90 || totalRotation == 270)
                                {
                                    activeSlotW = targetSlot.Height;
                                    activeSlotH = targetSlot.Width;
                                }

                                double finalDrawW, finalDrawH;
                                if (item.stretch)
                                {
                                    finalDrawW = activeSlotW;
                                    finalDrawH = activeSlotH;
                                }
                                else
                                {
                                    // 원본 이미지(Raw)를 가용 슬롯(activeSlot)에 비례 맞춤(Fit)
                                    double scaleX = activeSlotW / rawW;
                                    double scaleY = activeSlotH / rawH;
                                    double scale = Math.Min(scaleX, scaleY);
                                    
                                    finalDrawW = rawW * scale;
                                    finalDrawH = rawH * scale;
                                }

                                // E. 그리기 (중앙 기준이므로 -W/2, -H/2)
                                gfx.DrawImage(srcForm, -finalDrawW / 2, -finalDrawH / 2, finalDrawW, finalDrawH);

                                gfx.Restore(state);
                            }

                            // 마크 및 텍스트 그리기 (기존 동일)
                            foreach (var mark in sheetData.marks)
                            {
                                // 사용자가 요청한 CMYK 컬러 (0~100 백분율) -> PdfSharp(0.0~1.0) 환산 적용
                                XColor markColor = XColors.Black;
                                if (mark.color != null)
                                {
                                    markColor = XColor.FromCmyk(mark.color.c / 100.0, mark.color.m / 100.0, mark.color.y / 100.0, mark.color.k / 100.0);
                                }
                                
                                XPen markPen = new XPen(markColor, mark.thickness);
                                if (mark.type == "Line")
                                    gfx.DrawLine(markPen, XUnit.FromMillimeter(mark.x1).Point, XUnit.FromMillimeter(mark.y1).Point, XUnit.FromMillimeter(mark.x2).Point, XUnit.FromMillimeter(mark.y2).Point);
                                else if (mark.type == "Rect" || mark.type == "RECT")
                                    gfx.DrawRectangle(markPen, XUnit.FromMillimeter(mark.x1).Point, XUnit.FromMillimeter(mark.y1).Point, XUnit.FromMillimeter(mark.width ?? (mark.x2-mark.x1)).Point, XUnit.FromMillimeter(mark.height ?? (mark.y2-mark.y1)).Point);
                            }

                            if (sheetData.texts != null)
                            {
                                foreach (var text in sheetData.texts)
                                {
                                    try
                                    {
                                        var options = new XPdfFontOptions(PdfFontEncoding.Unicode);
                                        var style = text.isBold ? XFontStyleEx.Bold : XFontStyleEx.Regular;
                                        XFont font = null;
                                        try { font = new XFont(text.fontFamily, text.fontSize, style, options); } 
                                        catch { font = new XFont("Arial", text.fontSize, style, options); }
                                        
                                        XBrush brush = new XSolidBrush(XColor.FromCmyk(text.color.c / 100.0, text.color.m / 100.0, text.color.y / 100.0, text.color.k / 100.0));
                                        if (text.opacity < 1.0 && text.content == "TRIAL VERSION") brush = new XSolidBrush(XColor.FromArgb(40, 255, 0, 0));

                                        double x = XUnit.FromMillimeter(text.x).Point;
                                        double y = XUnit.FromMillimeter(text.y).Point;
                                        var state = gfx.Save();
                                        if (text.rotation != 0) gfx.RotateAtTransform(text.rotation, new XPoint(x, y));

                                        XStringFormat format = new XStringFormat();
                                        if (text.align == "C") format.Alignment = XStringAlignment.Center;
                                        else if (text.align == "R") format.Alignment = XStringAlignment.Far;
                                        else format.Alignment = XStringAlignment.Near;
                                        format.LineAlignment = XLineAlignment.Center;

                                        gfx.DrawString(text.content, font, brush, x, y, format);
                                        gfx.Restore(state);
                                    }
                                    catch { }
                                }
                            }

                            // [SECURITY] 강제 워터마크 적용 (엔진단에서 우회 불가)
                            if (!isLicensed)
                            {
                                XFont trialFont = new XFont("Arial", 40, XFontStyleEx.Bold);
                                XBrush trialBrush = new XSolidBrush(XColor.FromArgb(50, 255, 0, 0)); // Red with 20% opacity
                                
                                var tState = gfx.Save();
                                gfx.TranslateTransform(page.Width / 2, page.Height / 2);
                                gfx.RotateTransform(45);
                                gfx.DrawString("TRIAL VERSION", trialFont, trialBrush, new XPoint(0, 0), XStringFormats.Center);
                                gfx.Restore(tState);
                            }
                        } // using (XGraphics gfx)

                        // [OPTIMIZATION] 주기적 가비지 컬렉션 (대용량 메모리 릭 방지)
                        if (sheetCounter % 50 == 0)
                        {
                            GC.Collect();
                            GC.WaitForPendingFinalizers();
                        }
                    }
                    destDoc.Save(job.outputPath);
                } // using srcForm, destDoc
            }
        }
    }
}
