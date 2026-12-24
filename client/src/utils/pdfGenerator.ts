'use client';

/**
 * Client-side PDF generator for NetSec Tax Invoices & Quotations
 * Configured specifically for precise A4 Portrait dimension (210mm x 297mm)
 */
export async function generateAndDownloadPdf(
  element: HTMLElement,
  filename: string,
  onProgress?: (status: boolean) => void
): Promise<void> {
  if (!element) {
    console.error('PDF Generator: Target element not found');
    return;
  }

  try {
    if (onProgress) onProgress(true);

    // Dynamically import html2pdf to prevent SSR issues in Next.js
    const html2pdfModule = await import('html2pdf.js');
    const html2pdf: any = (html2pdfModule as any).default || html2pdfModule;

    const opt = {
      margin: [4, 4, 4, 4], // 4mm margin on A4
      filename: filename.endsWith('.pdf') ? filename : `${filename}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2, // Crisp 2x retina print resolution
        useCORS: true,
        letterRendering: true,
        scrollY: 0,
        scrollX: 0,
        windowWidth: 800, // Matches 794px A4 element width
        logging: false,
        backgroundColor: '#ffffff',
      },
      jsPDF: {
        unit: 'mm',
        format: 'a4',
        orientation: 'portrait',
        compress: true,
      },
      pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
    };

    await html2pdf().set(opt).from(element).save();
  } catch (err) {
    console.error('Error generating PDF:', err);
    // Fallback to native print dialog
    window.print();
  } finally {
    if (onProgress) onProgress(false);
  }
}
