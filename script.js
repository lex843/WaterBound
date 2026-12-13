/* Waterbound - the interactive parts of the site and the 3D islands.
 * No third-party 3D library. The island shapes are built here; the SVGs in assets are backup artwork.
 * The camera follows your scroll to move from one floating island to another.
 */
(() => {
    'use strict';
    // $ finds one element; $$ finds every matching element. We use them all over the page.
    const $ = selector => document.querySelector(selector);
    const $$ = selector => [...document.querySelectorAll(selector)];
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const chapters = $$('.chapter');
    // Order matters! Array position 0 is the first island, not "World 0" on screen.
    const chapterNames = [
        'SPAWN ISLAND',
        'THE SOURCE',
        'CRISIS CANYON',
        "PEOPLE'S VILLAGE",
        'REPAIR DOCK',
        'MISSION GARDEN',
        'COUNCIL WATCHTOWER',
        'KNOWLEDGE GATE',
        'RIPPLE SUMMIT'
    ];
    // Keep a number between a minimum and maximum (useful for scroll positions).
    const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
    // Blend between two values. For example, halfway from 0 to 10 is 5.
    const lerp = (from, to, amount) => from + (to - from) * amount;
    // Smooth out the camera movement so it doesn't jump suddenly.
    const smooth = amount => {
        const t = clamp(amount, 0, 1);
        return t * t * (3 - 2 * t);
    };
    // Ease toward a target each frame, so different frame rates still feel similar.
    const easeTo = (current, target, speed, seconds) => lerp(current, target, 1 - Math.exp(-speed * seconds));
    // The page section, 3D camera position, and mouse position.
    let currentZone = 0;
    let scrollProgress = 0;
    let worldProgress = 0;
    let px = 0, py = 0;
    let pointerActive = false;
    let toastTimer = null;
    function toast(message, duration = 3900) {
        const e = $('#toast');
        e.textContent = message;
        e.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => e.classList.remove('show'), duration);
    }
    const local = { get(k, fallback) {
            try {
                const v = localStorage.getItem('waterbound-' + k);
                return v === null ? fallback : JSON.parse(v);
            }
            catch {
                return fallback;
            }
        }, set(k, v) {
            try {
                localStorage.setItem('waterbound-' + k, JSON.stringify(v));
            }
            catch {
            }
        } };
    function clickChime(f = 550) {
        if (!soundOn)
            return;
        try {
            audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
            const o = audioCtx.createOscillator(), g = audioCtx.createGain(), now = audioCtx.currentTime;
            o.type = 'sine';
            o.frequency.setValueAtTime(f, now);
            o.frequency.exponentialRampToValueAtTime(f * 1.38, now + .13);
            g.gain.setValueAtTime(.0001, now);
            g.gain.exponentialRampToValueAtTime(.085, now + .01);
            g.gain.exponentialRampToValueAtTime(.0001, now + .21);
            o.connect(g);
            g.connect(audioCtx.destination);
            o.start();
            o.stop(now + .23);
        }
        catch {
            // Not every device lets websites create sounds.
        }
    }
    let soundOn = false, audioCtx = null;
    $('#sound-toggle').addEventListener('click', e => {
        soundOn = !soundOn;
        e.currentTarget.setAttribute('aria-pressed', String(soundOn));
        e.currentTarget.setAttribute('aria-label', soundOn ? 'Mute game sounds' : 'Turn on gentle game sounds');
        toast(soundOn ? 'Sound on.' : 'Sound off.');
        clickChime(650);
    });
    $$('.game-button,.repair-item,.quiz-option,.quest-dot').forEach(el => el.addEventListener('click', () => clickChime(440)));
    // The menu, the island shortcuts, and the pop-up help windows.
    const mobileMenu = $('#mobile-menu'), menuBtn = $('#menu-toggle');
    function setMenu(open) {
        mobileMenu.hidden = !open;
        menuBtn.setAttribute('aria-expanded', String(open));
        menuBtn.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
        document.body.classList.toggle('menu-open', open);
    }
    menuBtn.addEventListener('click', () => setMenu(mobileMenu.hidden));
    mobileMenu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setMenu(false)));
    window.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !mobileMenu.hidden)
            setMenu(false);
    });
    const dotContainer = $('#quest-dots');
    chapters.forEach((s, i) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quest-dot';
        btn.setAttribute('aria-label', `Travel to ${chapterNames[i]}`);
        btn.innerHTML = `<span>${chapterNames[i]}</span>`;
        btn.addEventListener('click', () => s.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth' }));
        dotContainer.append(btn);
    });
    function openDialog(id) {
        const dlg = $(id);
        if (typeof dlg.showModal === 'function') {
            dlg.showModal();
            document.body.classList.add('dialog-open');
        }
        else
            toast('Scroll down to find out how the islands work.');
    }
    function closeDialog(el) {
        el.closest('dialog')?.close();
        document.body.classList.remove('dialog-open');
    }
    $('#how-to-play').addEventListener('click', () => openDialog('#guide-dialog'));
    $('#meet-pip').addEventListener('click', () => openDialog('#pip-dialog'));
    $$('[data-close-dialog]').forEach(b => b.addEventListener('click', () => closeDialog(b)));
    $$('dialog').forEach(dlg => {
        dlg.addEventListener('close', () => document.body.classList.remove('dialog-open'));
        dlg.addEventListener('click', e => {
            if (e.target === dlg)
                closeDialog(e.target);
        });
    });
    // These little mouse effects are just decoration. Touchscreens do not need them.
    if (window.matchMedia('(hover:hover) and (pointer:fine)').matches && !reduced.matches) {
        const cursor = $('#cursor-dot'), glow = $('#pointer-glow');
        let cx = -100, cy = -100;
        window.addEventListener('pointermove', e => {
            px = (e.clientX / innerWidth - .5) * 2;
            py = (e.clientY / innerHeight - .5) * 2;
            cx = e.clientX;
            cy = e.clientY;
            pointerActive = true;
            cursor.style.left = cx + 'px';
            cursor.style.top = cy + 'px';
            glow.style.left = cx + 'px';
            glow.style.top = cy + 'px';
            cursor.style.opacity = '1';
            glow.style.opacity = '1';
        }, { passive: true });
        document.addEventListener('pointerover', e => {
            if (e.target.closest('button,a,input,textarea,label'))
                document.body.classList.add('cursor-hover');
        });
        document.addEventListener('pointerout', e => {
            if (e.target.closest('button,a,input,textarea,label'))
                document.body.classList.remove('cursor-hover');
        });
        $$('.magnetic').forEach(el => {
            el.addEventListener('pointermove', e => {
                const r = el.getBoundingClientRect();
                el.style.translate = `${(e.clientX - r.left - r.width / 2) * .12}px ${(e.clientY - r.top - r.height / 2) * .12}px`;
            });
            el.addEventListener('pointerleave', () => el.style.translate = '0 0');
        });
    }
    // Four little facts you can collect while moving through the first islands.
    const sparkFacts = {
        1: 'Water does more than stop thirst. It affects health, school, work, and the environment.',
        2: 'In 2024, about 106 million people still drank directly from rivers, lakes, and other surface water sources (WHO/UNICEF).',
        3: 'Not everyone has the same options. Rural and vulnerable communities are often the ones left waiting.',
        4: 'Building a water system is only step one. Someone has to test it, repair it, and keep it running.'
    };
    let sparks = local.get('sparks', []);
    if (!Array.isArray(sparks))
        sparks = [];
    function refreshSparks() {
        const btn = $('#spark-pickup');
        btn.hidden = !(sparkFacts[currentZone] && !sparks.includes(currentZone));
        $('#spark-count').textContent = String(sparks.length);
        btn.style.top = ({ 1: '29%', 2: '58%', 3: '26%', 4: '60%' })[currentZone] || '32%';
        btn.style.right = ({ 1: '16%', 2: '72%', 3: '14%', 4: '69%' })[currentZone] || '15%';
    }
    $('#spark-pickup').addEventListener('click', () => {
        if (!sparkFacts[currentZone] || sparks.includes(currentZone))
            return;
        sparks.push(currentZone);
        local.set('sparks', sparks);
        refreshSparks();
        clickChime(800);
        toast(`✦ New fact! ${sparkFacts[currentZone]}`, 5600);
    });
    refreshSparks();
    // The three tabs in the village: health, school, and dignity.
    const impactData = {
        health: {
            icon: '❤',
            text: 'Safe drinking water, working toilets, and somewhere to wash hands can prevent infections and help people stay healthy.'
        },
        education: {
            icon: '✎',
            text: 'It is much easier to focus on school when students have safe water, clean toilets, and a place to wash their hands.'
        },
        dignity: {
            icon: '✿',
            text: 'Having a private, usable toilet matters. It is about safety and dignity, especially for people who already face extra barriers.'
        }
    };
    const impactTabs = $$('.impact-tabs button');
    function setImpact(index) {
        const b = impactTabs[index], d = impactData[b.dataset.impact];
        impactTabs.forEach((btn, i) => {
            btn.setAttribute('aria-selected', String(i === index));
            btn.tabIndex = i === index ? 0 : -1;
        });
        const p = $('#impact-panel');
        p.setAttribute('aria-labelledby', b.id);
        p.innerHTML = `<span class="impact-panel-icon" aria-hidden="true">${d.icon}</span><p>${d.text}</p>`;
    }
    impactTabs.forEach((b, i) => {
        b.addEventListener('click', () => setImpact(i));
        b.addEventListener('keydown', e => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key))
                return;
            e.preventDefault();
            const n = e.key === 'Home' ? 0 : e.key === 'End' ? impactTabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + impactTabs.length) % impactTabs.length;
            setImpact(n);
            impactTabs[n].focus();
        });
    });
    // Each repair button has its own short explanation.
    const repairs = [
        ['Get safe water to people.', 'A tap is only useful when safe water actually comes out. Protect the source, treat and test the water, and keep the pipes in good shape.'],
        ['Make toilets usable for everyone.', 'Clean, accessible toilets and proper handwashing areas make a real difference. Wastewater also needs to be managed safely.'],
        ['Stop pollution before it reaches the water.', 'Keep rubbish, oil, and chemicals out of rivers and drains. Protect watersheds and check the water regularly.'],
        ['Ask local people what works.', 'People living there should have a say, alongside schools, water utilities, and local government. They know what is actually needed.']
    ];
    $$('.repair-item').forEach((b, i) => b.addEventListener('click', () => {
        $$('.repair-item').forEach((other, j) => {
            other.classList.toggle('active', i === j);
            other.setAttribute('aria-pressed', String(i === j));
        });
        $('#repair-detail').innerHTML = `<strong>${repairs[i][0]}</strong><p>${repairs[i][1]}</p>`;
        toast('Looking at: ' + repairs[i][0]);
    }));
    // This is the source-backed comparison chart for 2015 and 2024.
    const trend = {
        water: [68, 74, 'Safely managed drinking water'],
        sanitation: [48, 58, 'Safely managed sanitation'],
        hygiene: [66, 80, 'Basic hygiene services']
    };
    $$('[data-trend]').forEach(button => button.addEventListener('click', () => {
        $$('[data-trend]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
        const [before, after, name] = trend[button.dataset.trend];
        $('#trend-bar-2015').style.width = before + '%';
        $('#trend-bar-2024').style.width = after + '%';
        $('#trend-value-2015').textContent = before + '%';
        $('#trend-value-2024').textContent = after + '%';
        $('#trend-caption').textContent = `${name} • Up ${after - before} percentage points from 2015 to 2024.`;
        $('#trend-graph').setAttribute('aria-label', `${name} coverage increased from ${before} percent in 2015 to ${after} percent in 2024`);
        clickChime(620);
    }));
    // Five checkboxes. We save their state locally so refreshing does not wipe them.
    let completed = local.get('missions', []);
    if (!Array.isArray(completed))
        completed = [];
    const missions = $$('.mission-item input');
    missions.forEach((el, i) => {
        el.checked = completed.includes(i);
        el.addEventListener('change', () => {
            completed = missions.flatMap((e, j) => e.checked ? [j] : []);
            local.set('missions', completed);
            updateMissions();
            clickChime(600);
            if (completed.length === 5)
                toast('🏆 You checked all five. Now comes the part outside the screen!');
        });
    });
    function updateMissions() {
        const n = completed.length, percentage = Math.round(n / 5 * 100);
        $('#mission-count').textContent = `${n} / 5 COMPLETE`;
        $('#mission-percent').textContent = `${percentage}%`;
        $('#mission-progress-fill').style.width = percentage + '%';
        $('#mission-progressbar').setAttribute('aria-valuenow', String(percentage));
        $('#xp-total').textContent = `${n * 20} XP`;
        $('#reward-status').textContent = n === 5 ? 'WATER HERO' : n > 0 ? 'QUEST IN PROGRESS' : 'READY TO BEGIN';
    }
    $('#reset-missions').addEventListener('click', () => {
        missions.forEach(m => m.checked = false);
        completed = [];
        local.set('missions', []);
        updateMissions();
        toast('Checklist cleared on this device.');
    });
    updateMissions();
    // The promise is stored in the browser. The download button makes a plain text file.
    const storedPledge = local.get('pledge', null);
    if (storedPledge && typeof storedPledge === 'object') {
        $('#pledge-name').value = storedPledge.name || '';
        $('#pledge-action').value = storedPledge.action || '';
        $('#download-pledge').disabled = false;
        $('#pledge-message').textContent = 'Your last promise is still here. You can change it or download a copy.';
    }
    $('#pledge-form').addEventListener('submit', e => {
        e.preventDefault();
        const name = $('#pledge-name').value.trim(), action = $('#pledge-action').value.trim();
        if (!action) {
            $('#pledge-action').focus();
            return;
        }
        local.set('pledge', { name, action, date: new Date().toLocaleDateString() });
        $('#download-pledge').disabled = false;
        $('#pledge-message').textContent = '✓ Saved here. You can still edit it or download a copy.';
        clickChime(740);
        toast('✦ Promise saved in this browser.');
    });
    $('#download-pledge').addEventListener('click', () => {
        const p = local.get('pledge', null);
        if (!p || !p.action) {
            toast('Write and save your plan first.');
            return;
        }
        const text = `WEB OF GRACE AND SERVICE — MY SDG 6 PROMISE\n\nName: ${p.name || 'A water guardian'}\nDate saved: ${p.date || 'Not recorded'}\n\nI will help by:\n${p.action}\n\nGoal 6: Clean Water and Sanitation\n\nThis promise is a personal reflection and not a submission to an organization.\nSources: https://sdgs.un.org/goals/goal6\n`;
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'my-sdg6-water-promise.txt';
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 3000);
        toast('Your plan has been downloaded.');
    });
    // Only one quiz question shows at a time. The answer stays locked after you pick.
    const quiz = [
        {
            question: 'What is SDG 6 actually about?',
            options: [
                'Build more shopping centers',
                'Safe water and sanitation for everyone',
                'Only save electricity',
                'Replace all rivers with reservoirs'
            ],
            answer: 1,
            reason: 'Exactly. SDG 6 is about safe water and sanitation that everyone can access and keep using.'
        },
        {
            question: 'Which of these was still true in 2024?',
            options: [
                'No one lacked clean water',
                '2.1 billion people lacked safely managed drinking water',
                'Every school had basic hygiene',
                'Water access was identical in all countries'
            ],
            answer: 1,
            reason: 'The WHO/UNICEF 2025 update estimated 2.1 billion people without safely managed drinking water in 2024.'
        },
        {
            question: 'Which action would actually help?',
            options: [
                'Pour oil down the drain',
                'Share a statistic without checking it',
                'Report a leak and keep rubbish out of waterways',
                'Assume clear water is always safe'
            ],
            answer: 2,
            reason: 'Right. Reporting leaks and avoiding pollution are practical things we can do.'
        }
    ];
    let qi = 0, selected = null, score = 0, quizFinished = false;
    function renderQuiz() {
        const q = quiz[qi];
        selected = null;
        $('#quiz-step').textContent = `QUESTION ${qi + 1} OF ${quiz.length}`;
        $('#quiz-meter-fill').style.width = `${qi / quiz.length * 100}%`;
        $('#quiz-question').textContent = q.question;
        $('#quiz-options').replaceChildren();
        q.options.forEach((opt, i) => {
            const b = document.createElement('button');
            b.className = 'quiz-option';
            b.type = 'button';
            b.innerHTML = `<strong>${String.fromCharCode(65 + i)}</strong><span>${opt}</span>`;
            b.addEventListener('click', () => chooseAnswer(i));
            $('#quiz-options').append(b);
        });
        $('#quiz-feedback').textContent = 'Pick the answer you think is right.';
        $('#quiz-next').disabled = true;
        $('#quiz-next').innerHTML = qi === quiz.length - 1 ? 'SEE MY RESULTS <span>↗</span>' : 'NEXT QUESTION <span>↗</span>';
    }
    function chooseAnswer(i) {
        if (selected !== null)
            return;
        selected = i;
        const q = quiz[qi];
        if (i === q.answer)
            score++;
        $$('.quiz-option').forEach((b, j) => {
            b.disabled = true;
            if (j === q.answer)
                b.classList.add('correct');
            else if (j === i)
                b.classList.add('incorrect');
        });
        $('#quiz-feedback').textContent = (i === q.answer ? '✓ Yep, that is right! ' : 'Not this one. ') + q.reason;
        $('#quiz-next').disabled = false;
        clickChime(i === q.answer ? 740 : 350);
    }
    function quizResults() {
        quizFinished = true;
        $('#quiz-step').textContent = 'QUEST COMPLETE';
        $('#quiz-meter-fill').style.width = '100%';
        $('#quiz-question').textContent = `${score} OUT OF ${quiz.length} — ${score === 3 ? 'WATER GUARDIAN!' : 'QUEST FINISHED!'}`;
        $('#quiz-options').innerHTML = `<p style="grid-column:1/-1;font-size:17px;line-height:1.7">${score === 3 ? 'All three right! Nice work.' : 'You reached the end. If you missed something, you can always go back and check.'} Now try putting one of those ideas to use.</p>`;
        $('#quiz-feedback').textContent = 'The score is only part of it. What matters is what you do next.';
        $('#quiz-next').innerHTML = '↻ TRY THE QUIZ AGAIN';
        $('#quiz-next').disabled = false;
        toast('🎉 Finished! See what you can try outside the website.');
    }
    $('#quiz-next').addEventListener('click', () => {
        if (quizFinished) {
            qi = 0;
            score = 0;
            quizFinished = false;
            renderQuiz();
        }
        else if (qi === quiz.length - 1)
            quizResults();
        else {
            qi++;
            renderQuiz();
        }
    });
    renderQuiz();
    // Reveal panels when they come into view, and count the statistics up once.
    if ('IntersectionObserver' in window && !reduced.matches) {
        const revealTargets = $$('.narrative-panel,.mission-board,.mission-reward,.pledge-zone,.quiz-box,.resources-heading,.trend-console');
        revealTargets.forEach(el => el.classList.add('reveal-pending'));
        const observer = new IntersectionObserver(entries => entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('revealed');
                observer.unobserve(entry.target);
            }
        }), { threshold: .12, rootMargin: '0px 0px -30px 0px' });
        revealTargets.forEach(el => observer.observe(el));
        const counterObserver = new IntersectionObserver(entries => entries.forEach(entry => {
            if (!entry.isIntersecting)
                return;
            const el = entry.target, end = Number(el.dataset.counter), suffix = el.dataset.suffix || '';
            counterObserver.unobserve(el);
            const start = performance.now(), duration = 1200;
            function draw(now) {
                const fraction = smooth((now - start) / duration);
                el.textContent = (end * fraction).toFixed(1) + suffix;
                if (fraction < 1)
                    requestAnimationFrame(draw);
            }
            requestAnimationFrame(draw);
        }), { threshold: .5 });
        $$('[data-counter]').forEach(el => counterObserver.observe(el));
    }
    // Work out which island the visitor is reading, then update the HUD and camera target.
    const dots = $$('.quest-dot');
    let anchors = [];
    function refreshAnchors() {
        anchors = chapters.map(s => ({ top: s.getBoundingClientRect().top + window.scrollY, center: s.getBoundingClientRect().top + window.scrollY + s.offsetHeight * .45 }));
    }
    refreshAnchors();
    function updateScroll() {
        const y = window.scrollY, vh = window.innerHeight, h = document.documentElement.scrollHeight - window.innerHeight;
        scrollProgress = h > 0 ? y / h : 0;
        $('#scroll-progress').style.width = (scrollProgress * 100).toFixed(2) + '%';
        const viewportAnchor = y + vh * .45;
        let zone = 0;
        anchors.forEach((a, i) => {
            if (viewportAnchor >= a.top)
                zone = i;
        });
        zone = clamp(zone, 0, chapters.length - 1);
        if (zone !== currentZone) {
            currentZone = zone;
            $('#zone-label').textContent = chapterNames[currentZone];
            $('#world-number').textContent = `WORLD ${currentZone + 1}`;
            $('#journey-count').textContent = `${String(currentZone + 1).padStart(2, '0')} / 09`;
            document.body.dataset.world = String(currentZone);
            dots.forEach((d, i) => {
                d.classList.toggle('active', i === zone);
                d.setAttribute('aria-current', i === zone ? 'step' : 'false');
            });
            refreshSparks();
        }
        let i = 0;
        while (i < anchors.length - 2 && viewportAnchor > anchors[i + 1].center)
            i++;
        const a = anchors[i].center, b = anchors[Math.min(i + 1, anchors.length - 1)].center;
        worldProgress = i + smooth(b > a ? (viewportAnchor - a) / (b - a) : 0);
        worldProgress = clamp(worldProgress, 0, chapters.length - 1);
        $('#topbar').classList.toggle('scrolled', y > 40);
        $$('.desktop-nav a').forEach(link => {
            const t = link.getAttribute('href').slice(1);
            link.classList.toggle('active', t === chapters[zone].id);
        });
    }
    let scrollRaf = 0;
    window.addEventListener('scroll', () => {
        if (!scrollRaf)
            scrollRaf = requestAnimationFrame(() => {
                scrollRaf = 0;
                updateScroll();
            });
    }, { passive: true });
    window.addEventListener('resize', () => {
        refreshAnchors();
        updateScroll();
    }, { passive: true });
    updateScroll();
    document.body.dataset.world = String(currentZone);
    // Give the loading screen a moment before showing the first island.
    const loader = $('#loading');
    setTimeout(() => {
        loader.classList.add('hidden');
        setTimeout(() => loader.remove(), 900);
    }, reduced.matches ? 140 : 1000);
    /* ---- The 3D part (WebGL 1) ----
     * We build one mesh holding the nine islands, made of simple low-poly
     * houses, wells, trees, pipes, bridges, and Pip himself.
     * Every triangle carries its position, color, and a small movement value.
     */
    const canvas = $('#world');
    let gl;
    try {
        gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false, powerPreference: 'low-power' });
    }
    catch {
        gl = null;
    }
    function startIllustratedWorld() {
        canvas.style.display = 'none';
        const world = $('#fallback-world'), imgA = $('.fallback-a'), imgB = $('.fallback-b');
        world.classList.add('active');
        let prevA = -1, prevB = -1, lastPaint = 0;
        function fallbackFrame(t) {
            requestAnimationFrame(fallbackFrame);
            if (t - lastPaint < 32)
                return;
            lastPaint = t;
            const n = clamp(worldProgress, 0, 8), a = Math.floor(n), b = Math.min(8, a + 1), f = smooth(n - a);
            if (prevA !== a) {
                imgA.src = `assets/zone-${a}.svg`;
                prevA = a;
            }
            if (prevB !== b) {
                imgB.src = `assets/zone-${b}.svg`;
                prevB = b;
            }
            imgA.style.opacity = String(1 - f);
            imgB.style.opacity = String(f);
            const dir = ([false, false, true, false, true, false, false, true, false])[Math.round(n)];
            world.classList.toggle('is-left', dir);
            const mx = reduced.matches ? 0 : px * 4, my = reduced.matches ? 0 : py * 4;
            world.style.transform = `translate3d(${reduced.matches ? 0 : (f - .5) * 27}px,${reduced.matches ? 0 : Math.sin(n * 2) * 17}px,0) rotateY(${mx}deg) rotateX(${-my}deg) scale(${1 + Math.sin(n * Math.PI) * .035})`;
        }
        requestAnimationFrame(fallbackFrame);
        console.info('WebGL is unavailable, so the illustrated islands are being shown instead.');
    }
    if (!gl) {
        startIllustratedWorld();
        return;
    }
    // Vertex shader: takes each corner of a triangle, lights it, and adds subtle movement.
    // Shader code has a stricter syntax than regular JavaScript.
    const vs = `
attribute vec3 p;        // Position of this corner of the 3D shape.
attribute vec3 n;        // The direction the surface faces (used for lighting).
attribute vec3 col;      // Its base color.
attribute float mov;     // 0 for solid things, 1 for things with a tiny bit of movement.

uniform mat4 vp;         // Camera and perspective combined.
uniform float t;         // Time passed, for gentle animation.
uniform vec3 eye;        // The camera's position.
uniform vec3 fog;

varying vec3 vc;         // Send the adjusted color to the fragment shader.
varying float vf;        // Send the fog amount too.

void main() {
    vec3 pt = p;
    pt.y += sin(t * 1.2 + p.x * .22 + p.z * .16) * (.045 * mov);
    pt.x += sin(t * .5 + p.y * .28) * (.012 * mov);

    float light = .59 + max(dot(normalize(n), normalize(vec3(-.6, 1.0, .7))), 0.) * .44;
    vc = col * light;
    vf = clamp((distance(pt, eye) - 22.) / 53., 0., 1.);
    gl_Position = vp * vec4(pt, 1.);
}
`;
    // Fragment shader: uses that vertex color to color the surface pixels.
    const fs = `
precision mediump float;
varying vec3 vc;
varying float vf;
uniform vec3 fog;

void main() {
    if (vf > .99) discard;             // Do not draw very distant surfaces.
    gl_FragColor = vec4(mix(vc, fog, vf * .55), 1.);
}
`;
    function makeShader(type, source) {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
            throw new Error(gl.getShaderInfoLog(s));
        return s;
    }
    let prog;
    try {
        prog = gl.createProgram();
        gl.attachShader(prog, makeShader(gl.VERTEX_SHADER, vs));
        gl.attachShader(prog, makeShader(gl.FRAGMENT_SHADER, fs));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
            throw new Error(gl.getProgramInfoLog(prog));
    }
    catch (err) {
        console.warn('WebGL shader error:', err);
        startIllustratedWorld();
        return;
    }
    canvas.addEventListener('webglcontextlost', event => {
        event.preventDefault();
        startIllustratedWorld();
    }, { once: true });
    gl.useProgram(prog);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    const uniforms = { vp: gl.getUniformLocation(prog, 'vp'), t: gl.getUniformLocation(prog, 't'), eye: gl.getUniformLocation(prog, 'eye'), fog: gl.getUniformLocation(prog, 'fog') };
    let data = [];
    // A small palette keeps the different islands looking like part of one world.
    const colors = {
        grass: '#69c89b',
        grassLight: '#98edab',
        soil: '#674c83',
        soilLow: '#4c437a',
        water: '#45d5dd',
        waterDeep: '#2e7bc1',
        aqua: '#86ffe3',
        cream: '#fff7da',
        pink: '#ff93aa',
        yellow: '#ffe17f',
        orange: '#ffac71',
        blue: '#5977cf',
        indigo: '#263e85',
        roof: '#ed708f',
        white: '#f8f9ff',
        leaf: '#54b5a0',
        dark: '#1c315f',
        cloud: '#e9fcff',
        purple: '#b8a0fc',
        desert: '#eda37b',
        stone: '#b8aebc'
    };
    // WebGL stores colors as numbers between 0 and 1, not hex color strings.
    function rgb(v) {
        if (Array.isArray(v))
            return v;
        v = colors[v] || v;
        return [parseInt(v.slice(1, 3), 16) / 255, parseInt(v.slice(3, 5), 16) / 255, parseInt(v.slice(5, 7), 16) / 255];
    }
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const norm = v => {
        let l = Math.hypot(...v) || 1;
        return v.map(x => x / l);
    };
    // Every visible surface is eventually broken into triangles for the GPU.
    function tri(a, b, c, color, motion = 0) {
        const ab = b.map((v, i) => v - a[i]), ac = c.map((v, i) => v - a[i]);
        const n = norm(cross(ab, ac)), co = rgb(color);
        for (const v of [a, b, c])
            data.push(...v, ...n, ...co, motion);
    }
    function quad(a, b, c, d, col, m = 0) {
        tri(a, b, c, col, m);
        tri(a, c, d, col, m);
    }
    function box(x, y, z, w, h, d, color, m = 0, topColor = null) {
        const a = x - w / 2, b = x + w / 2, c = y - h / 2, e = y + h / 2, f = z - d / 2, g = z + d / 2;
        quad([a, e, g], [b, e, g], [b, c, g], [a, c, g], color, m);
        quad([b, e, f], [a, e, f], [a, c, f], [b, c, f], color, m);
        quad([b, e, g], [b, e, f], [b, c, f], [b, c, g], color, m);
        quad([a, e, f], [a, e, g], [a, c, g], [a, c, f], color, m);
        quad([a, e, f], [b, e, f], [b, e, g], [a, e, g], topColor || color, m);
        quad([a, c, g], [b, c, g], [b, c, f], [a, c, f], color, m);
    }
    function cyl(x, y, z, top, bottom, height, segments, color, topColor = color, m = 0) {
        const a = y - height / 2, b = y + height / 2;
        for (let i = 0; i < segments; i++) {
            const t = i / segments * Math.PI * 2, u = (i + 1) / segments * Math.PI * 2, ca = Math.cos(t), sa = Math.sin(t), cb = Math.cos(u), sb = Math.sin(u);
            const p = [x + top * ca, b, z + top * sa], q = [x + top * cb, b, z + top * sb], r = [x + bottom * cb, a, z + bottom * sb], s = [x + bottom * ca, a, z + bottom * sa];
            quad(p, q, r, s, color, m);
            tri([x, b, z], q, p, topColor, m);
            tri([x, a, z], s, r, color, m);
        }
    }
    function sphere(x, y, z, rx, ry, rz, color, m = 0, segments = 10, rings = 7) {
        for (let i = 0; i < rings; i++) {
            const v1 = -Math.PI / 2 + i / rings * Math.PI, v2 = -Math.PI / 2 + (i + 1) / rings * Math.PI;
            for (let j = 0; j < segments; j++) {
                const t1 = j / segments * 2 * Math.PI, t2 = (j + 1) / segments * 2 * Math.PI;
                const p = (v, t) => [x + rx * Math.cos(v) * Math.cos(t), y + ry * Math.sin(v), z + rz * Math.cos(v) * Math.sin(t)];
                quad(p(v1, t1), p(v1, t2), p(v2, t2), p(v2, t1), color, m);
            }
        }
    }
    function ring(x, y, z, rad, thickness, color, m = 0, segments = 22) {
        for (let i = 0; i < segments; i++) {
            const a = i / segments * Math.PI * 2, b = (i + 1) / segments * Math.PI * 2;
            let p = [x + Math.cos(a) * (rad + thickness), y + Math.sin(a) * (rad + thickness), z], q = [x + Math.cos(b) * (rad + thickness), y + Math.sin(b) * (rad + thickness), z], r = [x + Math.cos(b) * (rad - thickness), y + Math.sin(b) * (rad - thickness), z], s = [x + Math.cos(a) * (rad - thickness), y + Math.sin(a) * (rad - thickness), z];
            quad(p, q, r, s, color, m);
            quad([p[0], p[1], z - .24], [s[0], s[1], z - .24], [r[0], r[1], z - .24], [q[0], q[1], z - .24], color, m);
        }
    }
    function post(x, y, z, color = 'cream', h = 2) {
        cyl(x, y, z, .2, .22, h, 7, color);
    }
    function tree(x, z, scale = 1, c = 'leaf') {
        cyl(x, .35 * scale, z, .19 * scale, .24 * scale, 1.3 * scale, 7, 'soil');
        sphere(x, 1.25 * scale, z, .85 * scale, 1.07 * scale, .77 * scale, c, 0, 8, 6);
        sphere(x - .4 * scale, 1.5 * scale, z + .15 * scale, .59 * scale, .7 * scale, .62 * scale, 'grassLight', 0, 7, 5);
    }
    function house(x, z, body = 'cream', roof = 'roof', scale = 1) {
        box(x, 1.0 * scale, z, 2.1 * scale, 2.1 * scale, 1.9 * scale, body);
        box(x, 2.25 * scale, z, 2.35 * scale, .48 * scale, 2.2 * scale, roof);
        box(x - .27 * scale, .45 * scale, z + 1.01 * scale, .5 * scale, 1 * scale, .07 * scale, 'dark');
        box(x + .54 * scale, 1.23 * scale, z + 1.02 * scale, .53 * scale, .5 * scale, .07 * scale, 'water');
    }
    function flower(x, z, col = 'pink', s = 1) {
        cyl(x, .23 * s, z, .05 * s, .06 * s, .65 * s, 5, 'leaf');
        sphere(x, .55 * s, z, .23 * s, .23 * s, .23 * s, col, 1, 6, 4);
    }
    function person(x, z, shirt = 'pink', scale = 1) {
        sphere(x, 1.28 * scale, z, .24 * scale, .24 * scale, .24 * scale, 'cream', 1, 6, 5);
        box(x, .76 * scale, z, .34 * scale, .72 * scale, .24 * scale, shirt);
        box(x, .88 * scale, z, .82 * scale, .52 * scale, .08 * scale, 'cream');
        cyl(x - .1 * scale, .16 * scale, z, .05 * scale, .05 * scale, .42 * scale, 5, 'dark');
        cyl(x + .1 * scale, .16 * scale, z, .05 * scale, .05 * scale, .42 * scale, 5, 'dark');
    }
    function well(x, z, s = 1) {
        cyl(x, .32 * s, z, 1.0 * s, 1.0 * s, .65 * s, 10, 'stone', 'cream');
        cyl(x, .56 * s, z, .5 * s, .5 * s, .18 * s, 10, 'waterDeep', 'water');
        post(x - .75 * s, 1.08 * s, z, 'soil', 1.4 * s);
        post(x + .75 * s, 1.08 * s, z, 'soil', 1.4 * s);
        box(x, 1.86 * s, z, 1.72 * s, .16 * s, .16 * s, 'soilLow');
        cyl(x, 1.38 * s, z, .08 * s, .08 * s, .44 * s, 6, 'soilLow');
    }
    function flag(x, z, s = 1, color = 'aqua') {
        post(x, .72 * s, z, 'cream', 2.4 * s);
        box(x + .55 * s, 1.8 * s, z, .95 * s, .46 * s, .08 * s, color);
        sphere(x + .92 * s, 1.93 * s, z, .08 * s, .08 * s, .08 * s, 'white', 1, 5, 4);
    }
    function faucet(x, z, s = 1, drip = true) {
        cyl(x, 1.02 * s, z, .22 * s, .22 * s, 1.75 * s, 8, 'stone');
        box(x + .78 * s, 1.72 * s, z, 1.55 * s, .24 * s, .28 * s, 'stone');
        cyl(x + 1.46 * s, 1.42 * s, z, .16 * s, .16 * s, .65 * s, 8, 'stone');
        ring(x + .28 * s, 1.9 * s, z, .24 * s, .06 * s, 'aqua', 1, 14);
        if (drip)
            sphere(x + 1.46 * s, .86 * s, z, .11 * s, .2 * s, .11 * s, 'water', 1, 6, 5);
    }
    function bucket(x, z, s = 1, full = false) {
        cyl(x, .28 * s, z, .42 * s, .42 * s, .52 * s, 9, 'stone', full ? 'water' : 'cream');
        ring(x, .56 * s, z, .46 * s, .05 * s, 'yellow', 1, 14);
    }
    function towerTank(x, z, s = 1) {
        cyl(x, 1.76 * s, z, .78 * s, .78 * s, 3.5 * s, 10, 'blue', 'aqua');
        cyl(x, 3.62 * s, z, 1.05 * s, .98 * s, .42 * s, 10, 'aqua', 'cream');
        box(x, .36 * s, z, .95 * s, .72 * s, .95 * s, 'cream');
    }
    // Island storyteller toolkit — all details are actual WebGL geometry.
    function slab(x, y, z, w, d, color, h = .15) {
        box(x, y, z, w, h, d, color);
    }
    function brook(x, z, n = 5) {
        // Calm, connected stream surfaces that never separate during animation.
        for (let i = 0; i < n; i++) {
            const px = x + (i - (n - 1) / 2) * .92, pz = z + Math.sin(i * .55) * .34;
            cyl(px, .01, pz, .72, .72, .11, 12, 'waterDeep', 'water', 0);
            if (i < n - 1) {
                const nx = x + ((i + 1) - (n - 1) / 2) * .92, nz = z + Math.sin((i + 1) * .55) * .34;
                const mx = (px + nx) / 2, mz = (pz + nz) / 2;
                const len = Math.hypot(nx - px, nz - pz) + .22;
                box(mx, .01, mz, len, .10, .44, 'water');
            }
        }
    }
    function reservoir(x, z, r = 1.55) {
        cyl(x, -.17, z, r + .21, r + .21, .37, 16, 'stone', 'cream');
        cyl(x, .01, z, r, r, .14, 18, 'waterDeep', 'water', 0);
    }
    function safeJug(x, z, s = 1) {
        cyl(x, .40 * s, z, .28 * s, .29 * s, .65 * s, 10, 'aqua', 'water');
        cyl(x, .79 * s, z, .15 * s, .2 * s, .2 * s, 9, 'water', 'cream');
        box(x, .94 * s, z, .28 * s, .12 * s, .28 * s, 'blue');
        box(x, .46 * s, z + .28 * s, .31 * s, .13 * s, .04 * s, 'cream');
    }
    function filingBoard(x, z, s = 1) {
        post(x, 1.12 * s, z, 'soilLow', 2.3 * s);
        box(x, 2.1 * s, z, 2.5 * s, 1.58 * s, .21 * s, 'cream');
        box(x, 2.18 * s, z + .14 * s, 2.13 * s, 1.24 * s, .045 * s, 'blue');
        for (let k = 0; k < 4; k++)
            box(x - .76 * s + k * .49 * s, 2.31 * s + ((k % 2) * .17 * s), z + .18 * s, .32 * s, .13 * s, .06 * s, k % 2 ? 'yellow' : 'aqua');
        box(x, 1.86 * s, z + .2 * s, 1.55 * s, .08 * s, .06 * s, 'white');
    }
    function miniSchool(x, z, s = 1) {
        box(x, 1.12 * s, z, 2.8 * s, 2.25 * s, 2.1 * s, 'cream');
        box(x, 2.35 * s, z, 3.12 * s, .38 * s, 2.35 * s, 'yellow');
        box(x - .7 * s, 1.3 * s, z + 1.08 * s, .58 * s, .63 * s, .08 * s, 'aqua');
        box(x + .62 * s, 1.3 * s, z + 1.08 * s, .58 * s, .63 * s, .08 * s, 'aqua');
        box(x, .46 * s, z + 1.12 * s, .51 * s, .94 * s, .09 * s, 'blue');
        post(x + .99 * s, 3.08 * s, z - .45 * s, 'cream', 1.0 * s);
        box(x + 1.28 * s, 3.48 * s, z - .45 * s, .58 * s, .27 * s, .08 * s, 'aqua');
    }
    function miniClinic(x, z, s = 1) {
        box(x, 1.10 * s, z, 2.12 * s, 2.2 * s, 2.05 * s, 'white');
        box(x, 2.28 * s, z, 2.44 * s, .27 * s, 2.28 * s, 'pink');
        box(x, .55 * s, z + 1.04 * s, .48 * s, 1.08 * s, .08 * s, 'aqua');
        box(x, 1.72 * s, z + 1.08 * s, .72 * s, .14 * s, .08 * s, 'pink');
        box(x, 1.72 * s, z + 1.08 * s, .14 * s, .71 * s, .08 * s, 'pink');
    }
    function toilet(x, z, s = 1) {
        box(x, .92 * s, z, 1.22 * s, 1.82 * s, 1.16 * s, 'blue');
        box(x, 1.92 * s, z, 1.46 * s, .22 * s, 1.42 * s, 'aqua');
        box(x, .86 * s, z + .6 * s, .66 * s, 1.42 * s, .08 * s, 'indigo');
        sphere(x + .2 * s, 1.06 * s, z + .66 * s, .055 * s, .055 * s, .055 * s, 'yellow');
    }
    function handwash(x, z, s = 1) {
        post(x, 1.03 * s, z - .2 * s, 'stone', 1.75 * s);
        cyl(x, .96 * s, z + .2 * s, .52 * s, .54 * s, .22 * s, 12, 'cream', 'aqua');
        box(x, 1.80 * s, z + .13 * s, .9 * s, .14 * s, .2 * s, 'stone');
        box(x + .45 * s, 1.59 * s, z + .15 * s, .13 * s, .41 * s, .13 * s, 'stone');
        for (let i = 0; i < 3; i++)
            sphere(x - .25 * s + i * .25 * s, 1.43 * s, z + .2 * s, .10 * s, .15 * s, .1 * s, 'water', 1, 5, 4);
    }
    function dryCracks(x, z) {
        for (const [a, b, c, d] of [[-2, 0, -1, .35], [-1, .35, -.15, .85], [-.15, .85, 1.05, .38], [.55, -1.25, 1.4, -.48], [1.4, -.48, 2.3, -.18], [0, 1.8, .65, 2.4], [-1.7, 1.8, -.65, 2.2]]) {
            const xx = x + (a + c) / 2, zz = z + (b + d) / 2, dx = c - a, dz = d - b;
            const steps = Math.max(2, Math.ceil(Math.hypot(dx, dz) * 4));
            for (let k = 0; k < steps; k++) {
                const t = (k + .5) / steps;
                box(x + a + dx * t, .115, z + b + dz * t, .13, .08, .23, 'soilLow');
            }
        }
    }
    function deadTree(x, z, s = 1) {
        cyl(x, .72 * s, z, .13 * s, .18 * s, 1.42 * s, 6, 'soilLow');
        box(x - .31 * s, 1.28 * s, z, .75 * s, .11 * s, .12 * s, 'soilLow');
        box(x + .2 * s, 1.02 * s, z, .52 * s, .1 * s, .13 * s, 'soilLow');
    }
    function waterFlag(x, z, s = 1) {
        post(x, 1.4 * s, z, 'cream', 2.85 * s);
        box(x + .55 * s, 2.51 * s, z, 1.15 * s, .68 * s, .12 * s, 'blue');
        sphere(x + .55 * s, 2.51 * s, z + .085 * s, .16 * s, .22 * s, .055 * s, 'aqua', 1, 7, 5);
        sphere(x, 2.90 * s, z, .15 * s, .15 * s, .15 * s, 'yellow');
    }
    function clipboardPerson(x, z, shirt = 'pink', s = 1) {
        person(x, z, shirt, s);
        box(x + .12 * s, .85 * s, z + .22 * s, .36 * s, .48 * s, .07 * s, 'cream');
        box(x + .12 * s, 1.12 * s, z + .28 * s, .23 * s, .07 * s, .08 * s, 'yellow');
        for (let i = 0; i < 3; i++)
            box(x + .12 * s, .92 * s - i * .10 * s, z + .28 * s, .21 * s, .035 * s, .02 * s, 'blue');
    }
    function mechanic(x, z, s = 1) {
        person(x, z, 'orange', s);
        // A legible wrench: shaft, open jaws and bright metallic head.
        box(x + .43 * s, .77 * s, z + .25 * s, .65 * s, .11 * s, .11 * s, 'stone');
        sphere(x + .78 * s, .86 * s, z + .25 * s, .17 * s, .16 * s, .12 * s, 'stone');
        box(x + .89 * s, 1.01 * s, z + .25 * s, .09 * s, .21 * s, .11 * s, 'cream');
        box(x + .67 * s, 1.01 * s, z + .25 * s, .09 * s, .21 * s, .11 * s, 'cream');
    }
    function supplyPipe(x, z, len = 2.5) {
        box(x, .22, z, len, .24, .27, 'waterDeep');
        cyl(x - len / 2, .23, z, .2, .2, .37, 10, 'aqua');
        cyl(x + len / 2, .23, z, .2, .2, .37, 10, 'stone');
    }
    function trashBin(x, z, s = 1) {
        box(x, .50 * s, z, .72 * s, .90 * s, .64 * s, 'blue');
        box(x, 1.02 * s, z, .86 * s, .12 * s, .77 * s, 'aqua');
    }
    function gardenBed(x, z, s = 1) {
        box(x, .12, z, 2.5 * s, .22, 1.1 * s, 'soil');
        box(x, .27, z, 2.5 * s, .14, .18 * s, 'cream');
        for (let k = 0; k < 4; k++)
            flower(x + (k - 1.5) * .53 * s, z, k % 2 ? 'pink' : 'yellow', .52 * s);
    }
    function banner(x, z, w = 2.3) {
        post(x - w / 2, .68, z, 'cream', 1.48);
        post(x + w / 2, .68, z, 'cream', 1.48);
        box(x, 1.35, z, w, .43, .10, 'yellow');
        for (let i = 0; i < 4; i++)
            sphere(x - w * .31 + i * w * .20, 1.34, z + .07, .055, .06, .03, 'water', 0, 5, 4);
    }
    function crystal(x, y, z, color = 'aqua', s = 1) {
        cyl(x, y, z, .35 * s, .52 * s, .85 * s, 6, color, 'cream', 1);
        cyl(x, y + .57 * s, z, 0, .35 * s, .7 * s, 6, color, 'white', 1);
        sphere(x, y + 1.0 * s, z, .12 * s, .13 * s, .12 * s, 'yellow', 1, 6, 5);
    }
    function beacon(x, z, s = 1) {
        for (const dx of [-.78, .78])
            for (const dz of [-.62, .62])
                post(x + dx * s, .83 * s, z + dz * s, 'cream', 1.65 * s);
        box(x, 1.65 * s, z, 2.1 * s, .2 * s, 1.7 * s, 'blue');
        cyl(x, 2.24 * s, z, .20 * s, .36 * s, 1.15 * s, 8, 'stone', 'yellow');
        sphere(x, 2.92 * s, z, .44 * s, .44 * s, .44 * s, 'aqua', 1, 11, 7);
        ring(x, 2.9 * s, z, 1.15 * s, .08 * s, 'yellow', 1);
    }
    function deck(x, z, w = 5, d = 1.35) {
        box(x, .12, z, w, .28, d, 'soilLow', 0, 'cream');
        for (let i = -2; i <= 2; i++)
            box(x + i * w / 5, .28, z, .055, .045, d, 'stone');
    }
    function cloud(x, y, z, scale = 1) {
        sphere(x, y, z, 1.6 * scale, .5 * scale, .7 * scale, 'cloud', 1, 8, 5);
        sphere(x - 1.05 * scale, y + .17 * scale, z, .86 * scale, .54 * scale, .62 * scale, 'cloud', 1, 7, 5);
        sphere(x + .85 * scale, y + .3 * scale, z, .98 * scale, .67 * scale, .65 * scale, 'white', 1, 7, 5);
    }
    function pipe(x, y, z, s = 1) {
        box(x, y, z, 2.7 * s, .46 * s, .45 * s, 'waterDeep');
        cyl(x - 1.32 * s, y, z, .23 * s, .23 * s, .65 * s, 8, 'aqua');
    }
    // The floating chunk of land under each level.
    function platform(cx, cz, top = 'grass', side = 'soil', r = 7.9) {
        cyl(cx, -1.7, cz, r, r * .89, 2.2, 13, side, top);
        cyl(cx, -3.5, cz, r * .68, r * .29, 2.65, 12, 'soilLow', side);
        cyl(cx, -5.6, cz, r * .32, 0, 1.9, 10, 'soilLow');
    }
    let seed = 8743;
    function rand() {
        seed = (1664525 * seed + 1013904223) >>> 0;
        return seed / 4294967296;
    }
    const step = 21;
    const center = i => ({ x: i * step, z: (i % 3 - 1) * 2.1 });
    function islandDecoration(cx, cz, type) {
        const sparse = type === 2 ? [
            [-4.6, 3.6, 'stone'], [4.2, 2.7, 'orange'], [-5.1, -2.6, 'stone'], [4.8, -3.1, 'desert']
        ] : [
            [-5.0, 3.8, 'stone'], [5.0, 3.0, 'stone'], [-5.2, -3.2, 'stone'], [5.3, -3.4, 'stone']
        ];
        sparse.forEach(([dx, dz, col], i) => {
            if (type === 2)
                cyl(cx + dx, .08, cz + dz, .26, .34, .18, 6, col);
            else
                sphere(cx + dx, .08, cz + dz, .24, .16, .22, col, 0, 6, 4);
        });
    }
    // Build all nine islands from the shapes defined above.
    function makeWorld() {
        // Keep the original nine floating islands, portals, scroll-driven camera, and
        // interactive pointer parallax. Only their unique miniature worlds change.
        for (let i = 0; i < 9; i++) {
            const { x, z } = center(i);
            const surfaces = ['grassLight', 'grass', 'desert', 'grassLight', 'blue', 'leaf', 'grassLight', 'purple', 'grassLight'];
            platform(x, z, surfaces[i], i === 2 ? 'orange' : i === 7 ? 'indigo' : 'soil', i === 0 ? 8.7 : i === 8 ? 8.2 : 7.6);
            islandDecoration(x, z, i);
            // The stepping stones from the original 3D world are preserved.
            if (i < 8) {
                for (let j = 1; j <= 4; j++) {
                    const px = x + 8 + j * 1.3, pz = z + (center(i + 1).z - z) * j / 5;
                    box(px, -.1 + Math.sin(j * 1.5) * .22, pz, 1.6, .5, 1.45, j % 2 ? 'cream' : 'aqua', 1);
                }
            }
            if (i === 0) {
                reservoir(x + 1.2, z + 1.9, 2.48);
                brook(x + 2.4, z + 2.6, 4);
                ring(x + 2.8, 3.2, z - 1, 3.7, .2, 'yellow', 1);
                tree(x - 3.5, z - 1, .98, 'leaf');
                tree(x + 4, z + 2, 1.12, 'grassLight');
                house(x - 3.55, z + 2, 'cream', 'pink', .73);
                deck(x - 1.0, z + 3.5, 3.0, 1.0);
                banner(x - 1.2, z - 2.4, 2.5);
                safeJug(x - 1.35, z + 3.15, .82);
                for (let k = 0; k < 4; k++)
                    flower(x - 4.2 + k * .62, z + 4.0, k % 2 ? 'pink' : 'yellow', .52);
                // Existing Pip gains a scarf, explorer hat, bag and friendly hands.
                sphere(x + 2.5, 2.65, z + 2, .95, 1.12, .87, 'water', 1, 14, 9);
                cyl(x + 2.5, 3.83, z + 2, 0, .48, 1.25, 12, 'water', 'water', 1);
                sphere(x + 2.14, 2.77, z + 2.76, .115, .18, .12, 'dark', 1, 7, 5);
                sphere(x + 2.83, 2.77, z + 2.72, .115, .18, .12, 'dark', 1, 7, 5);
                sphere(x + 2.15, 2.81, z + 2.85, .045, .05, .04, 'white', 1);
                sphere(x + 2.84, 2.81, z + 2.81, .045, .05, .04, 'white', 1);
                sphere(x + 2.53, 2.37, z + 2.82, .18, .06, .07, 'pink', 1);
                sphere(x + 1.82, 1.79, z + 2, .27, .19, .28, 'orange', 1);
                sphere(x + 3.15, 1.79, z + 2, .27, .19, .28, 'orange', 1);
                cyl(x + 2.5, 3.57, z + 2.08, .98, .98, .22, 13, 'yellow', 'yellow');
                cyl(x + 2.5, 3.81, z + 2.08, .63, .63, .34, 13, 'orange', 'yellow');
                box(x + 2.54, 2.07, z + 2.56, 1.56, .19, .2, 'pink');
                box(x + 3.2, 2.21, z + 2.72, .39, .64, .30, 'yellow');
            }
            if (i === 1) {
                // Watershed mountain, waterfall, source basin and a small safe-water network.
                for (let j = 0; j < 5; j++)
                    cyl(x - 4.2 + j * .74, 1.45 + (j % 2) * .55, z - 2.7, .60, .85, 2.95 + (j % 2) * 1.1, 6, 'stone', 'grassLight');
                for (let j = 0; j < 7; j++)
                    box(x - 2.75 + j * .23, 1.2, z - 1.95, .17, 3.4, .14, j % 2 ? 'aqua' : 'water', 1);
                reservoir(x - .75, z - .2, 2.2);
                brook(x + 2, z + 1.4, 6);
                well(x + 2.85, z + 2.8, .67);
                towerTank(x - 3.5, z + 1.8, .81);
                supplyPipe(x - 1.7, z + 2.0, 2.9);
                safeJug(x + 4.45, z + 2.45, .78);
                toilet(x + 4.0, z - 2.35, .85);
                handwash(x + 1.45, z - 2.5, .78);
                banner(x + 1.25, z + 4.1, 2.1);
                waterFlag(x + 5.15, z - .2, .7);
                tree(x + 5, z + 3.0, .76);
                tree(x - 4.8, z + 3.1, .72);
                for (let k = 0; k < 5; k++)
                    sphere(x - 2.5 + k * .55, 2.9 + (k % 2) * .45, z - 1.35, .12, .24, .11, 'aqua', 1, 8, 5);
                ring(x + 1.05, 4.10, z - 3.1, 2.55, .17, 'yellow', 1);
            }
            if (i === 2) {
                // Split the island into bone-dry and healthy halves with a visual divide.
                box(x - 2.7, .01, z, 7.1, .19, 9.8, 'desert', 0, 'orange');
                box(x + 3.1, .02, z, 5.6, .19, 9.4, 'leaf', 0, 'grassLight');
                dryCracks(x - 3, z + .3);
                dryCracks(x - 4.5, z - 2.2);
                deadTree(x - 5.15, z - 3.0, 1.04);
                deadTree(x - 5.4, z + 2.5, .78);
                // Giant real faucet, with a single animated droplet above an EMPTY bucket.
                faucet(x - 4.2, z - 1.1, 2.55, true);
                bucket(x - .5, z - .95, 1.55, false);
                sphere(x - .57, 1.0, z - .9, .16, .25, .16, 'aqua', 1, 9, 7);
                box(x - .5, .2, z + 2.35, 2.65, .16, 1.9, 'soilLow');
                // The other half: filtration column, supply pipe and clear, FULL jugs.
                towerTank(x + 3.25, z - 1.9, 1.11);
                reservoir(x + 3.75, z + 2.55, 1.02);
                supplyPipe(x + 2.45, z + .46, 3.0);
                handwash(x + 5.3, z - .3, .82);
                safeJug(x + 2.15, z + 2.25, .9);
                safeJug(x + 3.0, z + 2.7, .82);
                box(x, .18, z, .17, .19, 9.8, 'cream'); // border between two realities
                banner(x + 3.65, z - 4, 2.2);
                ring(x + 2.15, 3.2, z - 3.2, 2.5, .16, 'aqua', 1);
            }
            if (i === 3) {
                miniSchool(x - 3.3, z - 2.35, .95);
                miniClinic(x + 2.70, z - 2.5, .92);
                toilet(x + 4.55, z + 1.42, .90);
                house(x - 4.6, z + 2.9, 'cream', 'roof', .84);
                house(x + 4.35, z - 3.6, 'aqua', 'roof', .66);
                well(x - .35, z - .45, 1.0);
                handwash(x + 2.25, z + 2.35, .85);
                // Learners, health workers and families queuing for a shared water point.
                clipboardPerson(x - 1.35, z + 2.05, 'yellow', .82);
                person(x + .25, z + 2.8, 'pink', .72);
                person(x + 1.7, z - .6, 'aqua', .74);
                bucket(x - 1.9, z + 3.15, .64, false);
                bucket(x + .20, z + 3.85, .61, true);
                safeJug(x + 2.12, z + 3.58, .62);
                filingBoard(x - 3.65, z + 2.1, .73);
                brook(x + 4.4, z + 3.2, 3);
                tree(x + 5.2, z + 2.5, .76);
                tree(x - 5.4, z - 2.8, .68);
                ring(x - 1.7, 4.1, z - 3, 2.6, .17, 'yellow', 1);
            }
            if (i === 4) {
                deck(x - 3.5, z + 3.9, 6.4, 1.12);
                towerTank(x - 4.0, z - 2, 1.04);
                cyl(x + 3.0, 1.04, z - 2.4, 1.55, 1.55, 2.1, 14, 'waterDeep', 'aqua');
                reservoir(x + 2.35, z + 2.18, 1.4);
                // A visible pipe route connects tanks to the clean-water store.
                supplyPipe(x - 2.4, z + .7, 3.5);
                supplyPipe(x + 1.2, z + .7, 3.6);
                for (let j = 0; j < 5; j++)
                    post(x - 4 + j * 2.0, .24, z + .55, 'aqua', .50);
                // Inspection desk, maintenance workers, filter media and readout.
                box(x + 4.55, 1.08, z + 1.85, 1.55, 2.20, 1.45, 'cream');
                box(x + 4.55, 2.32, z + 1.85, 1.73, .26, 1.63, 'yellow');
                box(x + 4.55, 1.50, z + 2.61, 1.02, .59, .08, 'blue');
                filingBoard(x - 5.7, z - .4, .68);
                mechanic(x - 4.8, z + 3.65, .9);
                mechanic(x - .2, z + 3.25, .8);
                safeJug(x + 3.7, z + 4.22, .92);
                safeJug(x + 4.45, z + 4.22, .92);
                for (let k = 0; k < 7; k++)
                    sphere(x + 1.52 + (k % 3) * .35, .9 + (k % 2) * .19, z + 1.8, .10, .11, .1, 'water', 1, 7, 5);
                ring(x, 4.85, z - 3.5, 2.65, .17, 'aqua', 1);
            }
            if (i === 5) {
                for (let k = 0; k < 2; k++)
                    gardenBed(x - 4.0 + k * 3.1, z - 3.2, .95);
                gardenBed(x - 2.7, z - 1.85, .82);
                tree(x - 5.2, z + .8, 1.03);
                tree(x + 5.3, z - 2.1, .94);
                // 1. Close the tap, 2. report leaks, 3. protect the stream.
                faucet(x - 3.4, z + 2.35, .75, false);
                filingBoard(x + 1.2, z - 3.05, .71);
                brook(x + 2.65, z + 3.05, 4);
                // 4. Share a verified fact; 5. join a supervised clean-up.
                banner(x + 4.0, z - 1.1, 1.95);
                trashBin(x + 4.2, z + 2.45, .94);
                person(x + 5.0, z + 1.15, 'yellow', .72);
                person(x - 1.0, z + 3.2, 'pink', .74);
                for (let j = 0; j < 8; j++)
                    flower(x - 5.5 + j * 1.35, z - 4.6, j % 2 ? 'yellow' : 'pink', .58);
                sphere(x + 2.7, 2.85, z - 1.8, .57, .68, .56, 'aqua', 1);
                ring(x + 1.2, 4.1, z - 3.1, 2.65, .2, 'leaf', 1);
            }
            if (i === 6) {
                // A vibrant village organized around the shared clean well.
                well(x, z + .12, 1.2);
                house(x - 4.6, z - 2.9, 'cream', 'pink', .76);
                house(x + 4.6, z - 3.0, 'yellow', 'roof', .73);
                house(x - 4.5, z + 3.15, 'aqua', 'blue', .72);
                // Circular neighborhood council area, clipboards and community seats.
                for (const [dx, dz, col] of [[-2.3, 2.2, 'pink'], [0, 2.7, 'yellow'], [2.2, 2.1, 'aqua']]) {
                    box(x + dx, .28, z + dz, .92, .36, .48, 'cream');
                    clipboardPerson(x + dx, z + dz, col, .78);
                }
                // Repair crew beside the actual pipes; large blue water-drop flag.
                supplyPipe(x - 2.0, z + 4.15, 2.7);
                mechanic(x - 2.7, z + 4.18, .86);
                waterFlag(x + 2.85, z - 3.65, 1.2);
                filingBoard(x - 4.5, z + .6, .85);
                // Tall, approachable council watchtower with a glowing lookout beacon.
                beacon(x + 4.85, z + 2.65, 1.18);
                tree(x + 5.5, z - 1.0, .68);
                tree(x - 5.4, z - .2, .66);
                safeJug(x + 1.2, z + 2.1, .68);
                banner(x + 2.45, z + 4.0, 1.45);
                ring(x + 1.05, 4.3, z - 2.4, 2.85, .20, 'aqua', 1);
            }
            if (i === 7) {
                // 3 themed challenge stones and a dramatic glowing archway.
                post(x - 2.75, 1.95, z - 1.5, 'cream', 4.0);
                post(x + 2.75, 1.95, z - 1.5, 'cream', 4.0);
                box(x, 3.98, z - 1.5, 6.25, .75, 1.48, 'cream');
                ring(x, 2.44, z - 1.62, 2.43, .35, 'aqua', 1, 32);
                ring(x, 2.44, z - 1.95, 1.79, .17, 'yellow', 1, 32);
                sphere(x, 2.44, z - 1.55, .68, .86, .62, 'water', 1);
                // Three numbered-looking runic crystals represent the three quiz questions.
                crystal(x - 3.3, 1.02, z + 2.65, 'pink', .85);
                crystal(x, 1.13, z + 3.65, 'aqua', .95);
                crystal(x + 3.3, 1.02, z + 2.65, 'yellow', .85);
                for (let k = 0; k < 3; k++) {
                    box(x - 1.7 + k * 1.7, .13, z + 1.2 + Math.sin(k) * .25, 1.15, .26, 1.0, k % 2 ? 'aqua' : 'cream');
                }
                filingBoard(x + 4.5, z - 1.5, .71);
                tree(x + 5.4, z + 2.0, .61, 'leaf');
                for (let k = 0; k < 5; k++)
                    sphere(x + (k - 2) * .8, 4.75 + (k % 2) * .22, z - 1.55, .14, .16, .14, 'yellow', 1, 6, 5);
            }
            if (i === 8) {
                reservoir(x + .9, z + 1, 3.18);
                brook(x - 2.8, z + 2.6, 7);
                deck(x - .45, z + 2.05, 3.3, .88); // a bridge over the stream
                for (let j = 0; j < 6; j++) {
                    const a = j * 2 * Math.PI / 6;
                    tree(x + Math.cos(a) * 5.4, z + Math.sin(a) * 4.9, .77 + rand() * .34, j % 2 ? 'grassLight' : 'leaf');
                }
                house(x - 4.3, z - 2.6, 'cream', 'pink', .79);
                waterFlag(x + 4.3, z - 3.0, 1.04);
                person(x - 1.6, z + .35, 'pink', .77);
                person(x - 2.65, z - .2, 'aqua', .72);
                person(x + 2.15, z - 2.5, 'yellow', .75);
                handwash(x + 4.7, z + 2.45, .72);
                for (let k = 0; k < 6; k++) {
                    const angle = k * Math.PI / 3;
                    flower(x + 4.2 * Math.cos(angle), z + 3.6 * Math.sin(angle), k % 2 ? 'yellow' : 'pink', .57);
                }
                ring(x + 1.2, 4.35, z - 3.5, 3.6, .25, 'yellow', 1, 30);
                ring(x + 1.2, 4.35, z - 3.65, 2.93, .09, 'aqua', 1, 30);
            }
            // Existing low-poly clouds still float around all nine island worlds.
            cloud(x - 5.5, 6 + rand() * 2, z - 7, 1.0 + rand() * .6);
            cloud(x + 8, 7.2 + rand() * 2, z - 9, .6 + rand() * .7);
        }
    }
    makeWorld();
    const verts = data.length / 10;
    const vertexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    data = [];
    const stride = 10 * 4;
    for (const [name, size, off] of [['p', 3, 0], ['n', 3, 3], ['col', 3, 6], ['mov', 1, 9]]) {
        const loc = gl.getAttribLocation(prog, name);
        if (loc < 0)
            continue;
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off * 4);
    }
    const fogs = [[.28, .39, .76], [.27, .47, .73], [.69, .43, .43], [.30, .46, .67], [.20, .51, .62], [.26, .62, .54], [.40, .38, .69], [.51, .39, .68], [.27, .54, .64]];
    function perspective(fov, aspect, near, far) {
        const f = 1 / Math.tan(fov / 2);
        const a = 1 / (near - far);
        return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * a, -1, 0, 0, 2 * far * near * a, 0]);
    }
    function lookAt(e, c) {
        let z = norm(e.map((v, i) => v - c[i])), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
        return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -x.reduce((s, v, i) => s + v * e[i], 0), -y.reduce((s, v, i) => s + v * e[i], 0), -z.reduce((s, v, i) => s + v * e[i], 0), 1]);
    }
    function mul(a, b) {
        const out = new Float32Array(16);
        for (let r = 0; r < 4; r++)
            for (let c = 0; c < 4; c++)
                for (let k = 0; k < 4; k++)
                    out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
        return out;
    }
    let W = 0, H = 0, eye = [0, 10, 22], target = [0, 0, 0], last = performance.now(), lastFrame = 0, fpsCap = 1000 / 46;
    const shift = [-3.8, -4.5, 4.6, -4.6, 4.7, -2.8, -4.0, 0, -.5];
    function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
        let w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
        if (w === W && h === H)
            return;
        W = w;
        H = h;
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, W, H);
    }
    // The drawing loop is called repeatedly while the tab is active.
    function frame(now) {
        requestAnimationFrame(frame);
        if (document.hidden)
            return;
        if (now - lastFrame < fpsCap && !reduced.matches)
            return;
        const dt = Math.min(.05, (now - last) / 1000 || .016);
        last = now;
        lastFrame = now;
        resize();
        const zoneFloat = worldProgress, i = Math.min(8, Math.floor(zoneFloat)), j = Math.min(8, i + 1), frac = smooth(zoneFloat - i), zi = center(i), zj = center(j);
        const x = lerp(zi.x, zj.x, frac), z = lerp(zi.z, zj.z, frac);
        const side = lerp(shift[i], shift[j], frac);
        const rx = reduced.matches ? 0 : pointerActive ? px : 0, ry = reduced.matches ? 0 : pointerActive ? py : 0;
        const desiredTarget = [x + side + rx * .7, 1.15 - ry * .35, z];
        const desiredEye = [x + side + 10.2 + rx * .9, 8.8 + ry * .9, z + 19.0];
        for (let k = 0; k < 3; k++) {
            eye[k] = easeTo(eye[k], desiredEye[k], reduced.matches ? 90 : 3.7, dt);
            target[k] = easeTo(target[k], desiredTarget[k], reduced.matches ? 90 : 3.7, dt);
        }
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const vp = mul(perspective(Math.PI / 3.0, W / H, .1, 175), lookAt(eye, target));
        gl.uniformMatrix4fv(uniforms.vp, false, vp);
        gl.uniform1f(uniforms.t, reduced.matches ? 0 : now / 1000);
        gl.uniform3fv(uniforms.eye, new Float32Array(eye));
        gl.uniform3fv(uniforms.fog, new Float32Array(fogs[Math.round(zoneFloat)] || fogs[0]));
        gl.drawArrays(gl.TRIANGLES, 0, verts);
        if (reduced.matches) {
            fpsCap = 1000 / 12;
        }
    }
    // Lower-power devices get smaller canvas pixels via DPR cap, one mesh, capped FPS.
    requestAnimationFrame(frame);
})();
