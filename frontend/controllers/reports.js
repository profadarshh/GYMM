import { gym } from '../models/session.js'
import { api } from '../models/api.js'
import { $ } from '../views/components.js'
import { report } from '../views/reports.js'
export async function download(f) {
  await api('export', { format: f, type: $('[name=report]').value })
  if (f === 'PDF') return window.print()
  const file = gym.name + '-' + report[0][1]
  if (f === 'XLSX') {
    const { default: write } = await import('write-excel-file/browser')
    return write(
      report.map((r, i) => r.map((value) => ({ value, fontWeight: i < 2 ? 'bold' : 'normal' }))),
      { columns: [20, 35, 35, 50].map((width) => ({ width })) },
    ).toFile(file + '.xlsx')
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(
      [
        '\ufeff' +
          report
            .map((r) =>
              r
                .map(
                  (v) =>
                    '"' +
                    String(v)
                      .replace(/^([\s=+@\-])/, "'$1")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(','),
            )
            .join('\r\n'),
      ],
      { type: 'text/csv' },
    ),
  )
  a.download = file + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
