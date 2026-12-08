// ===================== WEBGL SHADER BACKGROUND =====================
(function initShaderBackground() {
  const shaderCanvas = document.getElementById("shaderCanvas");
  if (!shaderCanvas) return;

  const gl =
    shaderCanvas.getContext("webgl") ||
    shaderCanvas.getContext("experimental-webgl");

  // Graceful fallback: keep a static dark gradient if WebGL unavailable
  if (!gl) {
    shaderCanvas.style.background =
      "radial-gradient(ellipse at 30% 20%, rgba(0,243,255,0.06), transparent 60%), radial-gradient(ellipse at 80% 80%, rgba(201,168,76,0.05), transparent 60%), #050505";
    return;
  }

  const vertexSrc = `
    attribute vec2 a_position;
    void main() {
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;

  // Elegant flowing nebula matching the cyan/gold cyberpunk theme
  const fragmentSrc = `
    precision highp float;
    uniform vec2 u_resolution;
    uniform float u_time;
    uniform vec2 u_mouse;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 6; i++) {
        v += a * noise(p);
        p *= 2.0;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / u_resolution.xy;
      vec2 p = uv;
      p.x *= u_resolution.x / u_resolution.y;

      float t = u_time * 0.04;

      // Domain warping for an elegant, organic flow
      vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, -t)));
      vec2 r = vec2(
        fbm(p + 3.5 * q + vec2(1.7, 9.2) + t * 0.4),
        fbm(p + 3.5 * q + vec2(8.3, 2.8) - t * 0.4)
      );
      float f = fbm(p + 3.5 * r);

      // Theme palette
      vec3 dark = vec3(0.015, 0.018, 0.028);
      vec3 cyan = vec3(0.0, 0.95, 1.0);
      vec3 gold = vec3(0.79, 0.66, 0.30);

      vec3 col = dark;
      col = mix(col, cyan * 0.55, clamp(f * f * 1.6, 0.0, 1.0));
      col = mix(col, gold * 0.45, clamp(length(r) * 0.55, 0.0, 1.0));
      col = mix(col, cyan * 0.30, clamp(q.x * q.x * 1.2, 0.0, 1.0));

      // Soft glow that follows the mouse
      vec2 m = u_mouse / u_resolution.xy;
      m.x *= u_resolution.x / u_resolution.y;
      float dist = length(p - m);
      col += cyan * 0.10 * smoothstep(0.5, 0.0, dist);

      // Keep it dark & elegant overall
      col *= 0.62;

      // Vignette
      float vig = smoothstep(1.25, 0.35, length(uv - 0.5));
      col *= vig;

      // Subtle film grain
      col += (hash(uv + fract(u_time)) * 0.025 - 0.0125);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  const vs = compile(gl.VERTEX_SHADER, vertexSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fragmentSrc);
  if (!vs || !fs) return;

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program));
    return;
  }
  gl.useProgram(program);

  // Fullscreen quad
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const aPos = gl.getAttribLocation(program, "a_position");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(program, "u_resolution");
  const uTime = gl.getUniformLocation(program, "u_time");
  const uMouse = gl.getUniformLocation(program, "u_mouse");

  // Cap device pixel ratio for performance
  const DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  let shaderMouse = { x: 0, y: 0 };

  function resizeShader() {
    const w = Math.floor(window.innerWidth * DPR);
    const h = Math.floor(window.innerHeight * DPR);
    shaderCanvas.width = w;
    shaderCanvas.height = h;
    gl.viewport(0, 0, w, h);
  }
  window.addEventListener("resize", resizeShader);
  resizeShader();

  window.addEventListener("mousemove", (e) => {
    // Flip Y for GL coordinate space
    shaderMouse.x = e.clientX * DPR;
    shaderMouse.y = (window.innerHeight - e.clientY) * DPR;
  });

  const start = performance.now();
  function renderShader() {
    const time = (performance.now() - start) * 0.001;
    gl.uniform2f(uRes, shaderCanvas.width, shaderCanvas.height);
    gl.uniform1f(uTime, time);
    gl.uniform2f(uMouse, shaderMouse.x, shaderMouse.y);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    requestAnimationFrame(renderShader);
  }
  renderShader();
})();

// ===================== CANVAS PARTICLES =====================
const canvas = document.getElementById("cyberCanvas");
const ctx = canvas.getContext("2d");

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

let mouse = { x: undefined, y: undefined };
let isMoving = false;
let particles = [];

window.addEventListener("mousemove", (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  isMoving = true;
});

class Particle {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.size = Math.random() * 2.5 + 0.5;
    this.speedX = (Math.random() - 0.5) * 0.6;
    this.speedY = (Math.random() - 0.5) * 0.6;
    this.life = 1;
    this.decay = Math.random() * 0.018 + 0.008;
    this.color = Math.random() > 0.5 ? "#00f3ff" : "#C9A84C";
  }
  update() {
    this.x += this.speedX;
    this.y += this.speedY;
    this.life -= this.decay;
    if (this.size > 0.1) this.size -= 0.008;
  }
  draw() {
    if (this.life <= 0) return;
    ctx.save();
    ctx.globalAlpha = this.life;
    ctx.shadowBlur = 12;
    ctx.shadowColor = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.restore();
  }
}

function animate() {
  // Fade previous frame transparently so the shader background stays visible
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "source-over";

  if (isMoving && mouse.x !== undefined) {
    for (let i = 0; i < 3; i++) particles.push(new Particle(mouse.x, mouse.y));
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    particles[i].update();
    particles[i].draw();
    if (particles[i].life <= 0) particles.splice(i, 1);
  }
  isMoving = false;
  requestAnimationFrame(animate);
}
animate();

// ===================== NAVBAR =====================
const navbar = document.getElementById("navbar");
window.addEventListener("scroll", () => {
  navbar.classList.toggle("scrolled", window.scrollY > 60);
});

// Hamburger
const hamburger = document.getElementById("hamburger");
const navLinks = document.getElementById("navLinks");
hamburger.addEventListener("click", () => {
  hamburger.classList.toggle("open");
  navLinks.classList.toggle("mobile-open");
});
navLinks.querySelectorAll("a").forEach((a) => {
  a.addEventListener("click", () => {
    hamburger.classList.remove("open");
    navLinks.classList.remove("mobile-open");
  });
});

// ===================== TYPING ANIMATION =====================
const phrases = [
  "Pengembang Web",
  "Mahasiswa Informatika",
  "Kreator Konten",
  "UI / UX Enthusiast",
];
let pi = 0,
  ci = 0,
  deleting = false;
const typingEl = document.getElementById("typingEl");

function type() {
  const phrase = phrases[pi];
  if (!deleting) {
    typingEl.textContent = phrase.slice(0, ci + 1);
    ci++;
    if (ci === phrase.length) {
      deleting = true;
      setTimeout(type, 1800);
      return;
    }
  } else {
    typingEl.textContent = phrase.slice(0, ci - 1);
    ci--;
    if (ci === 0) {
      deleting = false;
      pi = (pi + 1) % phrases.length;
    }
  }
  setTimeout(type, deleting ? 55 : 80);
}
setTimeout(type, 1000);

// ===================== SCROLL REVEAL =====================
const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("show");
        // Animate skill bars when about section visible
        if (e.target.closest("#about")) animateSkills();
        observer.unobserve(e.target);
      }
    });
  },
  { threshold: 0.12 },
);
document.querySelectorAll(".hidden").forEach((el) => observer.observe(el));

// ===================== SKILL BARS =====================
let skillsAnimated = false;
function animateSkills() {
  if (skillsAnimated) return;
  skillsAnimated = true;
  document.querySelectorAll(".skill-bar-fill").forEach((bar) => {
    const pct = bar.getAttribute("data-pct");
    setTimeout(() => {
      bar.style.width = pct + "%";
    }, 300);
  });
}

// ===================== PROFILE CARD TILT + SPOTLIGHT =====================
const card = document.getElementById("profileCard");
const spotlight = document.getElementById("cardSpotlight");
const cardInner = document.getElementById("cardInner");

// Click to flip the card and reveal the logo on the back
if (card && cardInner) {
  card.addEventListener("click", () => {
    cardInner.classList.toggle("flipped");
  });
}

// Smoothly interpolated spotlight position (spring-like easing)
let spotTargetX = 0,
  spotTargetY = 0,
  spotX = 0,
  spotY = 0;
let spotActive = false;

function spotLoop() {
  // Lerp towards target for a smooth, springy follow
  spotX += (spotTargetX - spotX) * 0.15;
  spotY += (spotTargetY - spotY) * 0.15;
  if (spotlight) {
    spotlight.style.left = spotX + "px";
    spotlight.style.top = spotY + "px";
  }
  requestAnimationFrame(spotLoop);
}
spotLoop();

if (card) {
  card.addEventListener("mouseenter", () => {
    card.style.transition = "transform 0.12s ease, box-shadow 0.3s ease";
  });
  card.addEventListener("mousemove", (e) => {
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    const rotX = -(y / rect.height) * 22;
    const rotY = (x / rect.width) * 22;
    card.style.transform = `perspective(1100px) rotateX(${rotX}deg) rotateY(${rotY}deg) translateZ(30px) scale(1.04)`;
    // Dynamic light-aware shadow
    card.style.boxShadow = `${-rotY}px ${rotX + 30}px 80px rgba(0,0,0,0.65), 0 0 50px rgba(0,243,255,0.12)`;

    // Update spotlight target relative to the card
    spotTargetX = e.clientX - rect.left;
    spotTargetY = e.clientY - rect.top;
    if (!spotActive) {
      // Snap on first enter to avoid sliding from corner
      spotX = spotTargetX;
      spotY = spotTargetY;
      spotActive = true;
    }
  });
  card.addEventListener("mouseleave", () => {
    card.style.transition = "transform 0.5s ease, box-shadow 0.5s ease";
    card.style.transform =
      "perspective(1100px) rotateX(0) rotateY(0) translateZ(0) scale(1)";
    card.style.boxShadow =
      "0 0 0 1px rgba(201,168,76,0.1), 0 30px 80px rgba(0,0,0,0.6), 0 0 40px rgba(0,243,255,0.05)";
    spotActive = false;
  });
}

// ===================== PROJECT MODAL =====================
const projectData = {
  "habit-builder": {
    tag: "Productivity App · PWA",
    title: "Habit Builder",
    desc: "Aplikasi pelacak kebiasaan dan tujuan harian yang menyimpan data di perangkat. Fitur yang saya kembangkan mencakup pencatatan kebiasaan harian, ringkasan progres dan streak, anggaran harian per kategori dengan pencatatan pengeluaran serta tabungan otomatis, mode terang/gelap, backup dan restore data, serta dukungan PWA untuk instalasi dan penggunaan offline.",
    gallery: [
      {
        src: "assets/images/habit-builder-budget.png",
        alt: "Dashboard anggaran dan target tabungan Habit Builder",
        caption: "Anggaran bulanan dan target tabungan",
      },
      {
        src: "assets/images/habit-builder-tracker.png",
        alt: "Pelacak kebiasaan harian Habit Builder",
        caption: "Pelacak kebiasaan dan progres bulanan",
      },
    ],
    link: "https://github.com/Davuriko/habit-builder",
    linkLabel: "Lihat source code di GitHub",
    tech: `<i class="devicon-html5-plain colored"></i><i class="devicon-css3-plain colored"></i><i class="devicon-javascript-plain colored"></i><i class="fa-solid fa-mobile-screen-button" style="color:#00f3ff;"></i><i class="fa-solid fa-wifi" style="color:#00f3ff;"></i>`,
  },
  kampusbite: {
    tag: "Full-Stack Web App",
    title: "KampusBite — Marketplace Kuliner Kampus",
    desc: "Marketplace kuliner kampus yang saya kembangkan dengan katalog dan pencarian menu, keranjang belanja, checkout langsung ke WhatsApp penjual, pelacakan pesanan, ulasan dan rating, serta dashboard penjual dan admin. Teknologi yang digunakan meliputi JavaScript, Node.js/Express, Vite, Prisma, dan MySQL. Proyek ini memiliki 84 unit test yang lulus dan disiapkan untuk deployment VPS.",
    image: "assets/images/kampusbite.png",
    link: "https://github.com/Davuriko/RPL_daffa_abdur_rasyid_2510101012",
    linkLabel: "Lihat source code di GitHub",
    tech: `<i class="devicon-javascript-plain colored"></i><i class="devicon-nodejs-plain colored"></i><i class="devicon-mysql-plain colored"></i><i class="fa-solid fa-shield-halved" style="color:#00f3ff;"></i>`,
  },
  "mbg-research": {
    tag: "Riset & Dokumentasi",
    title: "Analisis Program Makan Bergizi Gratis",
    desc: "Proyek kelompok berupa studi kasus implementasi Program Makan Bergizi Gratis di SMK Muhammadiyah 9 Cidodol, Jakarta Selatan. Kontribusi saya mencakup penyusunan proposal, pengelolaan blog WordPress, dan wawancara dengan narasumber dari pihak sekolah serta dapur SPPG.",
    image: "assets/images/mbg-program.png",
    link: "https://daffaabdurrasyidblog.wordpress.com/2026/10/25/kewarganegaraankel4/",
    linkLabel: "Lihat proyek di WordPress",
    tech: `<i class="fa-solid fa-magnifying-glass" style="color:#00f3ff;"></i><i class="fa-brands fa-wordpress" style="color:#00f3ff;"></i><i class="fa-solid fa-file-lines" style="color:#00f3ff;"></i>`,
  },
  "mbg-podcast": {
    tag: "Podcast & Wawancara",
    title: "Podcast Kewarganegaraan: Program MBG",
    desc: "Mewawancarai narasumber di SMK Muhammadiyah 9 Jakarta dan dapur SPPG sebagai bagian dari proyek podcast tentang pelaksanaan Program Makan Bergizi Gratis. Saya juga mengerjakan blog WordPress dan proposal proyek.",
    image: "assets/images/mbg-program.png",
    link: "https://daffaabdurrasyidblog.wordpress.com/2026/10/27/podcast-video-grafis/",
    linkLabel: "Lihat podcast di WordPress",
    tech: `<i class="fa-solid fa-microphone" style="color:#00f3ff;"></i><i class="fa-solid fa-comments" style="color:#00f3ff;"></i><i class="fa-brands fa-wordpress" style="color:#00f3ff;"></i>`,
  },
  "mbg-videographic": {
    tag: "Videografis",
    title: "Di Balik Piring MBG",
    desc: "Membuat videografis animasi flat 2D berdurasi sekitar dua menit, dilengkapi dubbing dan teks. Video ini merangkum hasil wawancara dari pihak dapur SPPG dan sekolah mengenai pelaksanaan, tantangan, serta evaluasi Program Makan Bergizi Gratis.",
    image: "assets/images/mbg-program.png",
    link: "https://daffaabdurrasyidblog.wordpress.com/2026/11/17/video-gravis/",
    linkLabel: "Lihat videografis di WordPress",
    tech: `<i class="fa-solid fa-film" style="color:#c9a84c;"></i><i class="fa-solid fa-microphone-lines" style="color:#c9a84c;"></i><i class="fa-solid fa-closed-captioning" style="color:#c9a84c;"></i>`,
  },
  "sdn-parapat": {
    tag: "Web Development",
    title: "Sistem Presensi SDN Parapat 1",
    desc: "Pengembangan menyeluruh sistem presensi dan penilaian berbasis web untuk SDN Parapat 1. Sistem ini dibangun dengan fokus pada efisiensi pendataan akademik, menggunakan arsitektur database terstruktur dan antarmuka pengguna yang sangat interaktif dan responsif.",
    image:
      "https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80",
    link: "https://github.com/Davuriko/absensi_parapat1_web",
    linkLabel: "Lihat source code di GitHub",
    tech: `<i class="devicon-html5-plain colored"></i><i class="devicon-css3-plain colored"></i><i class="devicon-javascript-plain colored"></i><i class="devicon-mysql-plain colored"></i><i class="devicon-python-plain colored"></i>`,
  },
  hackathon: {
    tag: "Branding & Design",
    title: "Law & Otter: The AI-Cyber Investigation",
    desc: "Bertanggung jawab mengoordinasikan desain visual, penyusunan moodboard, strategi branding, dan eksekusi poster untuk acara hackathon yang akan diselenggarakan 14-15 Agustus 2026.",
    image:
      "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=800&q=80",
    tech: `<i class="fa-solid fa-pen-nib" style="color:#00f3ff;"></i><i class="fa-solid fa-list-check" style="color:#00f3ff;"></i>`,
  },
  davuriko: {
    tag: "Content Creation",
    title: "DAVURIKO YouTube Channel",
    desc: "Manajemen dan pengembangan kanal YouTube DAVURIKO dengan eksplorasi sinematografi digital, estetika pencahayaan kontras tinggi, dan pengeditan visual ultra-realistis menyerupai kamera DSLR 8K.",
    image: "assets/images/davuriko-channel.png",
    link: "https://www.youtube.com/channel/UCAP1yvxj6WDlfkgfGeewhQA",
    linkLabel: "Kunjungi channel YouTube",
    tech: `<i class="fa-solid fa-video" style="color:#C9A84C;"></i><i class="fa-solid fa-copyright" style="color:#C9A84C;"></i><a href="https://www.youtube.com/channel/UCAP1yvxj6WDlfkgfGeewhQA" target="_blank" rel="noopener noreferrer" aria-label="Kunjungi channel YouTube DAVURIKO" class="project-social-link"><i class="fa-brands fa-youtube" style="color:#ff0033;" title="YouTube"></i></a>`,
  },
  carakadita: {
    tag: "Apresiasi Organisasi",
    title: "Media Kreatif CARAKADITA 2025/2026",
    desc: "Menerima apresiasi atas kontribusi dan kerja selama menjabat sebagai Media Kreatif CARAKADITA periode 2025/2026. Sertifikat bernomor 289/Cert-Carakadita/Pradita/XII/2026, diterbitkan di Tangerang pada 11 September 2026.",
    image: "",
    link: "assets/documents/sertifikat-carakadita-daffa.pdf",
    linkLabel: "Lihat sertifikat (PDF)",
    tech: `<i class="fa-solid fa-award" style="color:#c9a84c;"></i><i class="fa-solid fa-photo-film" style="color:#00f3ff;"></i>`,
  },
  "scout-instructor": {
    tag: "Pengalaman Mengajar · Keahlian Non-Akademik",
    title: "Pengajar Pramuka SDN Parapat 1",
    desc: "Selama dua tahun, saya menjadi pengajar Pramuka di SDN Parapat 1. Saya mendampingi siswa dalam kegiatan dan latihan kepramukaan, serta mengikuti berbagai lomba Pramuka bersama mereka.",
    gallery: [
      {
        src: "assets/images/pramuka-lomba-lt-ii.jpeg",
        alt: "Daffa bersama regu Pramuka di Lomba Tingkat II",
        caption: "Lomba Tingkat II (LT-II)",
      },
      {
        src: "assets/images/pramuka-dokumentasi.jpeg",
        alt: "Dokumentasi kegiatan lomba bersama regu Pramuka SDN Parapat 1",
        caption: "Dokumentasi kegiatan Pramuka",
      },
    ],
    tech: `<i class="fa-solid fa-compass" style="color:#00f3ff;"></i><i class="fa-solid fa-people-group" style="color:#c9a84c;"></i>`,
  },
};

const modal = document.getElementById("projectModal");
const closeBtn = document.getElementById("closeBtn");
const modalLink = document.getElementById("modalLink");
const modalLinkLabel = document.getElementById("modalLinkLabel");
const modalSourceLink = document.getElementById("modalSourceLink");
const modalSourceLinkLabel = document.getElementById("modalSourceLinkLabel");
const modalGallery = document.getElementById("modalGallery");

document.querySelectorAll(".project-card").forEach((card) => {
  card.addEventListener("click", function () {
    const id = this.getAttribute("data-id");
    const d = projectData[id];
    if (!d) return;
    document.getElementById("modalTag").textContent = d.tag;
    document.getElementById("modalTitle").textContent = d.title;
    document.getElementById("modalDesc").textContent = d.desc;
    const modalImage = document.getElementById("modalImg");
    const modalImageWrap = modalImage.parentElement;
    modalGallery.hidden = !d.gallery;
    modalGallery.replaceChildren();
    if (d.gallery) {
      modalImageWrap.hidden = true;
      d.gallery.forEach((photo) => {
        const figure = document.createElement("figure");
        const image = document.createElement("img");
        const caption = document.createElement("figcaption");
        image.src = photo.src;
        image.alt = photo.alt;
        image.loading = "lazy";
        caption.textContent = photo.caption;
        figure.append(image, caption);
        modalGallery.appendChild(figure);
      });
    } else {
      modalImageWrap.hidden = !d.image;
      if (d.image) modalImage.src = d.image;
    }
    document.getElementById("modalTech").innerHTML = d.tech;
    modalLink.hidden = !d.link;
    if (d.link) {
      modalLink.href = d.link;
      modalLinkLabel.textContent = d.linkLabel || "Buka proyek";
    }
    modalSourceLink.hidden = !d.sourceLink;
    if (d.sourceLink) {
      modalSourceLink.href = d.sourceLink;
      modalSourceLinkLabel.textContent =
        d.sourceLabel || "Lihat source code";
    }
    modal.classList.add("show-modal");
  });
});

closeBtn.addEventListener("click", () => modal.classList.remove("show-modal"));
modal.addEventListener("click", (e) => {
  if (e.target === modal) modal.classList.remove("show-modal");
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") modal.classList.remove("show-modal");
});

// ===================== TECH ICON LABELS =====================
const allCards = document.querySelectorAll(".project-card");
let labelTimer = null;

function clearAllTechLabels() {
  allCards.forEach((c) => {
    const lbl = c.querySelector(".tech-label");
    if (lbl) {
      lbl.classList.remove("show");
      lbl.textContent = "";
    }
    c.querySelectorAll(".tech-icons i").forEach((ic) =>
      ic.classList.remove("active"),
    );
  });
}

allCards.forEach((card) => {
  const label = card.querySelector(".tech-label");
  const icons = card.querySelectorAll(".tech-icons i");
  icons.forEach((icon) => {
    icon.addEventListener("click", (e) => {
      // Don't open the project modal when clicking an icon
      e.stopPropagation();
      const name = icon.getAttribute("title") || "";

      // Show only one label at a time across all cards
      clearAllTechLabels();
      icon.classList.add("active");
      if (label) {
        label.textContent = "» " + name;
        label.classList.add("show");
      }

      // Auto-hide after 2 seconds
      if (labelTimer) clearTimeout(labelTimer);
      labelTimer = setTimeout(clearAllTechLabels, 2000);
    });
  });
});
