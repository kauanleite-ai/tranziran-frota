import { ImageResponse } from 'next/og'

export const size = { width: 512, height: 512 }
export const contentType = 'image/png'

export default function Icon() {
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
      <div style={{ display: 'flex', fontSize: 150, fontWeight: 800 }}>TRZ</div>
      <div
        style={{
          background: '#D62839',
          display: 'flex',
          height: 18,
          marginTop: 18,
          width: 250,
        }}
      />
      <div style={{ display: 'flex', fontSize: 42, marginTop: 22 }}>FROTA</div>
    </div>,
    size
  )
}
