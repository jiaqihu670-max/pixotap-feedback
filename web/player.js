// Small original album covers rendered from layered landscapes.
function cover(canvas, index) {
  const ctx = canvas.getContext('2d')
  canvas.width = canvas.height = 900
  let seed = 1041 + index * 132
  function rand() {
    seed = Math.imul(seed, 16807) >>> 0
    return seed / 4294967296
  }
  const palettes = [
    [
      '#f7e9c5',
      '#ffcc8f',
      '#f46235',
      '#d79463',
      '#9c6852',
      '#475955',
      '#214746',
      '#102f2e',
      '#0f2725',
      '#f0b471',
    ],
    [
      '#bed6d7',
      '#eaced0',
      '#fff5ba',
      '#ab94ad',
      '#716689',
      '#514e76',
      '#404472',
      '#262f54',
      '#181e3f',
      '#dfabbc',
    ],
    [
      '#f4cf91',
      '#faf4bf',
      '#ed8158',
      '#dfbd74',
      '#93a46e',
      '#54845f',
      '#2a634c',
      '#114332',
      '#102d23',
      '#a6bc89',
    ],
  ]
  const p = palettes[index]
  function grad(y0, y1, a, b) {
    const g = ctx.createLinearGradient(0, y0, 0, y1)
    g.addColorStop(0, a)
    g.addColorStop(1, b)
    ctx.fillStyle = g
    ctx.fillRect(0, y0, 900, y1 - y0)
  }
  function shape(points, color) {
    ctx.fillStyle = color
    ctx.beginPath()
    for (const [x, y] of points) ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fill()
  }
  function pine(x, y, h, c) {
    const points = [[x, y - h]]
    for (let i = 1; i < 32; i++) {
      const side = i < 16 ? 1 : -1
      const a = (i < 16 ? i : 32 - i) / 16
      const d = h * side * (i % 2 ? 0.09 : 0.155) * (0.24 + rand() * 0.38 + a * 0.65)
      points.push([x + d, y - h + h * a * (0.95 + rand() * 0.08)])
    }
    shape(points, c)
    ctx.fillRect(x - h * 0.013, y - h, h * 0.026, h * 1.08)
  }
  function ridge(coords, color, noise = 4, forest = 0) {
    const line = []
    let drift = 0
    for (let i = 1; i < coords.length; i++) {
      const [a, b] = coords[i - 1],
        [c, d] = coords[i]
      for (let x = a; x < c; x += 2) {
        drift = drift * 0.85 + (rand() - 0.5) * noise
        const y = b + ((x - a) / (c - a)) * (d - b) + drift
        line.push([x, y])
        if (forest && rand() > 0.5) pine(x, y + 4, forest * (rand() * 0.9 + 0.1), color)
      }
    }
    shape([...line, [coords.at(-1)[0], 900], [coords[0][0], 900]], color)
  }
  grad(0, 605, p[0], p[1])
  const sx = [559, 350, 465][index]
  ctx.fillStyle = p[2]
  ctx.beginPath()
  ctx.arc(sx, 323, 149, 0, Math.PI * 2)
  ctx.fill()
  for (let j = 0; j < 12; j++) {
    const x = rand() * 980 - 80,
      y = 70 + rand() * 320
    for (let k = 0; k < 14; k++) {
      const w = rand() * 180
      ctx.fillStyle = '#fff7db35'
      ctx.fillRect(x - w / 2 + rand() * 75, y + rand() * 8, w, rand() * 2.8)
    }
  }
  ridge(
    [
      [0, 361],
      [143, 293],
      [201, 355],
      [324, 319],
      [436, 418],
      [570, 445],
      [760, 321],
      [900, 390],
    ],
    p[3],
    6,
  )
  ridge(
    [
      [0, 372],
      [88, 336],
      [223, 409],
      [322, 432],
      [400, 465],
      [554, 484],
      [681, 415],
      [766, 398],
      [900, 280],
    ],
    p[4],
    6,
  )
  ridge(
    [
      [0, 339],
      [110, 402],
      [257, 439],
      [380, 505],
      [490, 542],
      [524, 551],
      [635, 498],
      [751, 465],
      [900, 384],
    ],
    p[5],
    4,
    10,
  )
  ridge(
    [
      [0, 403],
      [149, 474],
      [262, 493],
      [369, 547],
      [540, 573],
      [633, 554],
      [818, 476],
      [900, 441],
    ],
    p[6],
    4,
    20,
  )
  ridge(
    [
      [0, 514],
      [101, 521],
      [208, 566],
      [403, 590],
      [604, 587],
      [802, 539],
      [900, 491],
    ],
    p[7],
    3,
    25,
  )
  grad(579, 900, p[1], p[9])
  for (let i = 0; i < 1900; i++) {
    const x = rand() * 900,
      y = 579 + rand() * 321
    ctx.fillStyle = rand() > 0.5 ? p[5] + '28' : '#fff6cf77'
    ctx.fillRect(x, y, rand() * 59, rand() * 2.2)
    if (i % 5 === 0) {
      const w = rand() * (y - 507) * 0.43
      ctx.fillStyle = '#fff3caac'
      ctx.fillRect(sx - w / 2 + (rand() - 0.5) * w, y, w, rand() * 4)
    }
  }
  shape(
    [
      [0, 453],
      [155, 547],
      [335, 584],
      [403, 595],
      [0, 608],
    ],
    p[7],
  )
  shape(
    [
      [900, 487],
      [753, 558],
      [629, 585],
      [596, 592],
      [900, 602],
    ],
    p[7],
  )
  for (let i = 0; i < 8; i++) {
    const x = 176 + rand() * 167,
      y = 129 + rand() * 110,
      s = 5 + rand() * 12
    shape(
      [
        [x - s, y - s * 0.6],
        [x - 4, y - s * 0.45],
        [x, y - 1],
        [x + s * 0.6, y - s * 0.42],
        [x + s, y - s * 0.4],
        [x, y + 2],
      ],
      p[7],
    )
  }
  const boat = index === 1 ? 402 : 525
  shape(
    [
      [boat - 42, 658],
      [boat + 36, 658],
      [boat + 23, 667],
      [boat - 25, 667],
    ],
    p[8],
  )
  shape(
    [
      [boat, 652],
      [boat, 580],
      [boat - 36, 652],
    ],
    '#fff3cf',
  )
  shape(
    [
      [boat + 4, 652],
      [boat + 4, 594],
      [boat + 26, 652],
    ],
    p[2],
  )
  ridge(
    [
      [0, 570],
      [158, 673],
      [259, 719],
      [408, 791],
      [583, 835],
      [690, 779],
      [814, 706],
      [900, 695],
    ],
    p[7],
    4,
    23,
  )
  ridge(
    [
      [0, 710],
      [100, 734],
      [345, 813],
      [469, 878],
      [601, 863],
      [810, 737],
      [900, 754],
    ],
    p[8],
    5,
    25,
  )
  for (let i = 0; i < 64; i++) {
    const x = rand() * 900
    const y = 730 + Math.sin(x / 293) * 173
    const h = rand() * Math.abs(470 - x) * 0.56 + 50
    pine(x, y, h, p[8])
  }
  pine(41, 762, 424, p[8])
  pine(126, 851, 350, p[8])
  pine(848, 848, 340, p[8])
  const image = ctx.getImageData(0, 0, 900, 900)
  for (let i = 0; i < image.data.length; i += 4) {
    const grain = (rand() + rand() - 1) * 31
    for (let j = 0; j < 3; j++) image.data[i + j] += grain
  }
  ctx.putImageData(image, 0, 0)
}

// A short locally synthesized instrumental loop, generated only when Play is pressed.
function sound(context, index) {
  const sr = 24000
  const length = 24
  const buffer = context.createBuffer(1, length * sr, sr)
  const data = buffer.getChannelData(0)
  function note(key, time, volume, duration) {
    const hz = 440 * 2 ** ((key - 69) / 12)
    for (let i = 0; i < sr * duration; i++) {
      const t = i / sr,
        a = t * 2 * Math.PI * hz
      const env = Math.min(1, t * 32) * Math.exp((-4 * t) / duration) * Math.min(1, (duration - t) * 10)
      data[(Math.floor(time * sr) + i) % data.length] +=
        volume * env * (Math.sin(a) + 0.24 * Math.sin(a * 2.002) + 0.1 * Math.sin(3 * a))
    }
  }
  const base = [50, 53, 48][index]
  const chords = [
    [0, 7, 11, 16],
    [-3, 4, 7, 12],
    [5, 12, 16, 19],
    [7, 14, 17, 21],
  ]
  for (let bar = 0; bar < 8; bar++) {
    const t = bar * 3,
      chord = chords[(bar + index) % 4]
    note(base + chord[0] - 12, t, 0.16, 3.5)
    chord.forEach((n, j) => note(n + base, t + j * 0.09, 0.07, 3.2))
    for (let i = 0; i < 6; i++) {
      const key = base + 12 + chord[[0, 2, 1, 3, 1, 2][i]]
      if ((i + bar) % 5) note(key, t + i * 0.5, 0.065, 1.3)
    }
  }
  return buffer
}

export function player(root, icon, settings) {
  let song = 0,
    pos = 37,
    source,
    context,
    start,
    interval,
    loop = false,
    shuffle = false
  const songs = [
    ['Sunset Ferry', '落日渡口', 144],
    ['Blue Hour', '暮色时分', 168],
    ['Into the Pines', '松林深处', 120],
  ]
  const liked = new Set()
  const $ = (s) => root.querySelector(s)
  const control = (id, name, label) =>
    '<button class="control ' +
    id +
    '" aria-label="' +
    label +
    '" title="' +
    label +
    '" data-pixotap="' +
    id +
    '">' +
    icon(name) +
    '</button>'
  root.innerHTML = `
    <div class="sleeve" data-pixotap="art"><canvas role="img" aria-label="山林、湖水与帆船的专辑插画"></canvas></div>
    <div class="deck">
      <div class="station" data-pixotap="station"><i class="meter"><i></i><i></i><i></i><i></i><i></i></i> FOREST RADIO <span class="track"></span></div>
      <div class="now"><div><h2 data-pixotap="title"></h2><p data-pixotap="artist"></p></div>${control('like', 'heart', '收藏')}</div>
      <div class="timeline" data-pixotap="seek"><div class="wave"></div><input aria-label="播放进度" type="range" min="0" step="1">
      <div class="times"><span class="at"></span><span class="total"></span></div></div>
      <div class="controls">${control('shuffle', 'shuffle', '随机播放')}${control('prev', 'prev', '上一首')}${control('play', 'play', '播放')}${control('next', 'next', '下一首')}${control('repeat', 'repeat', '单曲循环')}</div>
    </div>`
  function update(data) {
    for (const k of ['title', 'art', 'play', 'seek', 'like']) {
      if (data[k]) root.style.setProperty('--' + k, data[k] + 'px')
      else root.style.removeProperty('--' + k)
    }
    root.classList.toggle('boost', !!data.contrast)
  }
  update(settings)
  const time = (n) =>
    String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(Math.floor(n) % 60).padStart(2, '0')
  const cursor = () => (source ? pos + context.currentTime - start : pos)
  function paint() {
    const t = cursor(),
      duration = songs[song][2]
    if (t >= duration) {
      switchTo(loop ? song : (song + 1) % 3)
      return
    }
    $('.at').textContent = time(t)
    $('input').value = t
    Array.from($('.wave').children).forEach((bar, i) => bar.classList.toggle('past', i < (t / duration) * 98))
  }
  function toggle(el, pressed) {
    el.setAttribute('aria-pressed', String(pressed))
    el.classList.toggle('on', pressed)
  }
  function load() {
    const [name, cn, duration] = songs[song]
    $('h2').textContent = name
    $('.now p').textContent = '林间电台  /  ' + cn
    $('.track').textContent = '0' + (song + 1) + ' / 03'
    $('.total').textContent = time(duration)
    $('input').max = duration
    toggle($('.like'), liked.has(song))
    cover($('canvas'), song)
    $('.wave').innerHTML = Array.from({ length: 98 }, (_, i) => {
      const n = i + song * 7
      const h =
        9 + Math.abs(Math.sin(n * 0.113) * Math.sin(n * 0.31 + 1.44)) * 53 + 27 * Math.abs(Math.sin(n * 0.78))
      return '<i style="height:' + h.toFixed(1) + '%"></i>'
    }).join('')
    paint()
  }
  function stop() {
    pos = cursor()
    source?.stop()
    source = null
    clearInterval(interval)
    $('.play').innerHTML = icon('play')
    $('.play').setAttribute('aria-label', ($('.play').title = '播放'))
    root.classList.remove('playing')
  }
  function play() {
    context ??= new AudioContext()
    context.resume()
    source = context.createBufferSource()
    source.buffer = sound(context, song)
    source.loop = true
    source.connect(context.destination)
    start = context.currentTime
    source.start(0, pos % 24)
    interval = setInterval(paint, 200)
    $('.play').innerHTML = icon('pause')
    $('.play').setAttribute('aria-label', ($('.play').title = '暂停'))
    root.classList.add('playing')
  }
  function switchTo(i) {
    const keep = !!source
    stop()
    pos = 0
    song = i
    load()
    if (keep) play()
  }
  $('input').oninput = (e) => {
    const keep = !!source,
      value = Number(e.target.value)
    stop()
    pos = Math.min(value, songs[song][2] - 0.01)
    paint()
    if (keep) play()
  }
  $('.play').onclick = () => (source ? stop() : play())
  $('.prev').onclick = () => switchTo((song + 2) % 3)
  $('.next').onclick = () => switchTo((song + 1 + Number(shuffle && Math.random() < 0.5)) % 3)
  $('.repeat').onclick = (e) => toggle(e.currentTarget, (loop = !loop))
  $('.shuffle').onclick = (e) => toggle(e.currentTarget, (shuffle = !shuffle))
  $('.like').onclick = (e) => {
    if (liked.has(song)) liked.delete(song)
    else liked.add(song)
    toggle(e.currentTarget, liked.has(song))
  }
  load()
  return {
    update,
    destroy() {
      stop()
      context?.close()
    },
  }
}
