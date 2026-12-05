import type { Metadata } from "next";
import { IBM_Plex_Sans_Thai } from "next/font/google";
import "./globals.css";

// ฟอนต์เดียวทั้งเว็บ อ่านภาษาไทยชัด และมีตัวละตินในชุดเดียวกันให้เส้นกลมกลืน
const plexThai = IBM_Plex_Sans_Thai({
  variable: "--font-plex-thai",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "CampAlert · ค่ายไหนดี รวมค่ายที่ยังเปิดรับสมัคร",
  description:
    "CampAlert รวมค่ายและกิจกรรมจาก CAMPHUB ที่ยังเปิดรับสมัครไว้ในที่เดียว พร้อมวันจัด สถานที่ ค่าใช้จ่าย และกำหนดปิดรับสมัคร",
};

// ตั้งธีมและขนาดก่อนวาดหน้าแรก เพื่อไม่ให้จอวาบสีขาวแล้วค่อยเปลี่ยนเป็นมืด
const displayScript = `(function(){try{var d=document.documentElement;var t=localStorage.getItem("campalert.theme")||"system";var z=localStorage.getItem("campalert.uiSize")||"md";var m=window.matchMedia("(prefers-color-scheme: dark)").matches;d.classList.toggle("dark",t==="dark"||(t==="system"&&m));if(z==="sm"||z==="md"||z==="lg"){d.setAttribute("data-size",z);}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="th"
      suppressHydrationWarning
      className={`${plexThai.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: displayScript }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
