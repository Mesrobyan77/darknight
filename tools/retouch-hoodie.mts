import sharp from 'sharp'
const f = 'server/assets/bases/hoodie-mocha-front.jpg'
const buf = await sharp(f).toBuffer()
const pts = [[246,98],[300,106],[328,122],[350,150],[368,186],[600,244],[600,0],[246,0]].map(([x,y]) => `${x + 600},${y}`).join(' ')
const svg = await sharp(Buffer.from(`<svg width="1200" height="1380"><polygon points="${pts}" fill="rgb(247,247,247)"/></svg>`)).blur(2.5).png().toBuffer()
const dots = Buffer.from(`<svg width="1200" height="1380"><path d="M848 101 L900 106 L930 122 L948 140 L942 150 L930 142 L905 138 L860 122 Z" fill="rgb(194,150,126)"/></svg>`)
const out = await sharp(buf).composite([{ input: svg }, { input: await sharp(dots).blur(1.5).png().toBuffer() }]).jpeg({ quality: 88 }).toBuffer()
await sharp(out).toFile(f)
await sharp(out).extract({ left: 600, top: 0, width: 600, height: 480 }).jpeg().toFile('.pexels-cache/s/hand.jpg')
