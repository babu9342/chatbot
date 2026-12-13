const PDFDocument = require('pdfkit');

function streamConversationPdf(res, conversation) {
  const safeTitle = (conversation.title || 'NexaAI-Conversation')
    .replace(/[^a-zA-Z0-9-_ ]/g, '')
    .trim()
    .slice(0, 60) || 'NexaAI-Conversation';

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.pdf"`);

  const doc = new PDFDocument({ margin: 50, size: 'A4' });
  doc.pipe(res);

  doc.fontSize(20).fillColor('#0f172a').text('NexaAI Conversation Export', { align: 'left' });
  doc.moveDown(0.3);
  doc.fontSize(13).fillColor('#334155').text(conversation.title || 'Untitled Conversation');
  doc.fontSize(9).fillColor('#64748b').text(`Exported: ${new Date().toLocaleString()}`);
  doc.moveDown(0.8);
  doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor('#cbd5e1').stroke();
  doc.moveDown(1);

  for (const msg of conversation.messages || []) {
    const roleLabel = msg.role === 'user' ? 'You' : `NexaAI (${msg.model || msg.provider || 'AI'})`;
    const timeLabel = msg.timestamp ? new Date(msg.timestamp).toLocaleString() : '';

    doc.fontSize(11).fillColor(msg.role === 'user' ? '#1d4ed8' : '#0f172a').text(roleLabel, {
      continued: Boolean(timeLabel),
    });
    if (timeLabel) {
      doc.fontSize(9).fillColor('#94a3b8').text(`  •  ${timeLabel}`);
    }
    doc.moveDown(0.25);
    doc.fontSize(10.5).fillColor('#1e293b').text(msg.content || '', {
      align: 'left',
      lineGap: 3,
    });

    if (msg.webSources && msg.webSources.length > 0) {
      doc.moveDown(0.3);
      doc.fontSize(9).fillColor('#475569').text('Web Sources:');
      msg.webSources.forEach((src, i) => {
        doc.fontSize(8.5).fillColor('#2563eb').text(`[${i + 1}] ${src.title} - ${src.url}`);
      });
    }

    doc.moveDown(0.9);
  }

  doc.end();
}

function formatConversationTxt(conversation) {
  const lines = [
    '========================================',
    'NexaAI Conversation Export',
    `Title: ${conversation.title || 'Untitled Conversation'}`,
    `Exported: ${new Date().toISOString()}`,
    '========================================',
    '',
  ];

  for (const msg of conversation.messages || []) {
    const roleLabel = msg.role === 'user' ? 'YOU' : `NEXAAI [${msg.provider || ''} / ${msg.model || ''}]`;
    const timeLabel = msg.timestamp ? new Date(msg.timestamp).toLocaleString() : '';
    lines.push(`${roleLabel}${timeLabel ? ` (${timeLabel})` : ''}:`);
    lines.push(msg.content || '');
    if (msg.webSources && msg.webSources.length > 0) {
      lines.push('');
      lines.push('Web Sources:');
      msg.webSources.forEach((s, idx) => {
        lines.push(`  [${idx + 1}] ${s.title} (${s.url})`);
      });
    }
    lines.push('');
    lines.push('----------------------------------------');
    lines.push('');
  }

  return lines.join('\n');
}

module.exports = {
  streamConversationPdf,
  formatConversationTxt,
};
