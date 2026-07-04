
/**
 * ==========================================
 * UNIVERSAL FILE SERVICE
 * Handles extraction of text from various file formats
 * ==========================================
 */

export const extractYouTubeTranscript = async (html: string): Promise<string> => {
  try {
    const captionsRegex = /"captionTracks":(\[.*?\])/;
    const match = html.match(captionsRegex);
    if (!match) {
      throw new Error("Tidak ada subtitle/caption yang ditemukan di video ini. Pastikan video memiliki CC/Subtitle.");
    }
    
    const captionTracks = JSON.parse(match[1]);
    let track = captionTracks.find((t: any) => t.languageCode === 'id') || 
                captionTracks.find((t: any) => t.languageCode === 'en') || 
                captionTracks[0];
                
    if (!track || !track.baseUrl) throw new Error("URL subtitle tidak ditemukan.");
    
    const transcriptUrl = track.baseUrl;
    let transcriptXml = "";
    try {
      const transcriptResponse = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(transcriptUrl)}`);
      if (transcriptResponse.ok) {
        const transcriptData = await transcriptResponse.json();
        transcriptXml = transcriptData.contents || "";
      }
    } catch (e) {
      console.warn("Primary CORS proxy failed, trying secondary proxy...", e);
    }

    if (!transcriptXml) {
      const fallbackResponse = await fetch(`https://corsproxy.io/?${encodeURIComponent(transcriptUrl)}`);
      if (!fallbackResponse.ok) {
        throw new Error("Gagal mengambil subtitle YouTube. Layanan CORS proxy tidak merespons.");
      }
      transcriptXml = await fallbackResponse.text();
    }
    
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(transcriptXml, "text/xml");
    const textNodes = xmlDoc.getElementsByTagName("text");
    
    let transcript = "";
    for (let i = 0; i < textNodes.length; i++) {
      const text = textNodes[i].textContent || "";
      const decodedText = text.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
      transcript += decodedText + " ";
    }
    
    if (!transcript || !transcript.trim()) throw new Error("Subtitle kosong.");
    return transcript;
  } catch (error: any) {
    console.error("YouTube Transcript Error:", error);
    throw new Error("Gagal mengambil transkrip YouTube: " + error.message);
  }
};
export const fetchUrlContent = async (url: string): Promise<string> => {
  try {
    const response = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(url)}`);
    if (!response.ok) throw new Error('Network response was not ok.');
    const data = await response.json();
    const html = data.contents;
    
    if (url.includes('youtube.com/watch') || url.includes('youtu.be/')) {
      return await extractYouTubeTranscript(html);
    }
    
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const scripts = doc.querySelectorAll('script, style, nav, footer, header, aside');
    scripts.forEach(s => s.remove());
    
    return doc.body.textContent || "";
  } catch (error: any) {
    console.error("Error fetching URL:", error);
    throw new Error(error.message || "Gagal mengambil konten dari URL.");
  }
};

// --- CLIENT-SIDE LOCAL FILE EXTRACTORS ---

export const extractTextFromPdf = async (file: File): Promise<string> => {
  const arrayBuffer = await file.arrayBuffer();
  // @ts-ignore
  const pdfjsLib = window.pdfjsLib;
  if (!pdfjsLib) throw new Error("Pustaka PDF.js belum dimuat di browser.");

  // Set workerSrc to match the loaded library version
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  let fullText = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const pageText = textContent.items.map((item: any) => item.str).join(" ");
    fullText += `[Halaman ${i}]\n${pageText}\n\n`;
  }
  return fullText;
};

export const extractTextFromImage = async (file: File): Promise<string> => {
  // @ts-ignore
  const { createWorker } = await import("https://esm.sh/tesseract.js@5.0.5");
  const worker = await createWorker('ind+eng');
  const ret = await worker.recognize(file);
  await worker.terminate();
  return ret.data.text || "";
};

export const extractTextFromPptx = async (file: File): Promise<string> => {
  const arrayBuffer = await file.arrayBuffer();
  // @ts-ignore
  const { default: JSZip } = await import("https://esm.sh/jszip@3.10.1");
  const zip = new JSZip();
  const pptx = await zip.loadAsync(arrayBuffer);
  
  let fullText = "";
  let slideIndex = 1;
  
  while (true) {
    const slidePath = `ppt/slides/slide${slideIndex}.xml`;
    if (!pptx.files[slidePath]) break;
    
    const slideXmlText = await pptx.files[slidePath].async("text");
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(slideXmlText, "text/xml");
    const textNodes = xmlDoc.getElementsByTagName("a:t");
    
    let slideText = "";
    for (let i = 0; i < textNodes.length; i++) {
      slideText += (textNodes[i].textContent || "") + " ";
    }
    
    fullText += `[Slide ${slideIndex}]\n${slideText.trim()}\n\n`;
    slideIndex++;
  }
  
  if (!fullText) {
    throw new Error("Tidak ada teks yang dapat diekstrak dari slide presentasi ini.");
  }
  
  return fullText;
};

export const extractTextFromFile = async (file: File): Promise<string> => {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.pdf')) {
    return await extractTextFromPdf(file);
  } else if (lowerName.endsWith('.pptx') || lowerName.endsWith('.ppt')) {
    return await extractTextFromPptx(file);
  } else if (/\.(jpe?g|png|webp|bmp)$/i.test(lowerName)) {
    return await extractTextFromImage(file);
  } else if (lowerName.endsWith('.txt') || lowerName.endsWith('.md')) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error(`Gagal membaca berkas ${file.name}`));
      reader.readAsText(file);
    });
  } else {
    throw new Error(`Format berkas ${file.name} tidak didukung untuk ekstraksi teks.`);
  }
};
