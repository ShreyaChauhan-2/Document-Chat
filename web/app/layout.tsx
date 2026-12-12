import './globals.css'
export const metadata = { title: 'Docchat', description: 'Ask questions of your own documents, with sources.' }
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>
}
