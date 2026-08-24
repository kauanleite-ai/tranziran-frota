import { ImageResponse } from 'next/og'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        alignItems: 'center',
        background: '#0B1B3A',
        color: '#FFFFFF',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'Arial, sans-serif',
        height: '100%',
        justifyContent: 'center',
        width: '100%',
      }}
    >
      <div style={{ display: 'flex', fontSize: 54, fontWeight: 800 }}>TRZ</div>
      <div
        style={{
          background: '#D62839',
          display: 'flex',
          height: 7,
          marginTop: 7,
          width: 92,
        }}
      />
      <div style={{ display: 'flex', fontSize: 17, marginTop: 8 }}>FROTA</div>
    </div>,
    size
  )
}
