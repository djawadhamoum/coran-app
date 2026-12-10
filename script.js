// --- 1. SÉLECTION DES ÉLÉMENTS ---
const surahSelect = document.getElementById("surah-select");
const reciterSelect = document.getElementById("reciter-select");
const modeSelect = document.getElementById("mode-select");
const versesContainer = document.getElementById("verses-container");
const surahTitleAr = document.getElementById("surah-title-ar");
const surahTitleFr = document.getElementById("surah-title-fr");
const resumeBadge = document.getElementById("resume-badge");

const btnPlay = document.getElementById("btn-play");
const btnPrev = document.getElementById("btn-prev");
const btnNext = document.getElementById("btn-next");
const btnRepeat = document.getElementById("btn-repeat");
const statusBadge = document.getElementById("status-badge");

// Hadiths
const hadithCollectionSelect = document.getElementById("hadith-collection");
const hadithSearchInput = document.getElementById("hadith-search");
const btnRandomHadith = document.getElementById("btn-random-hadith");
const hadithSpotlight = document.getElementById("hadith-spotlight");
const hadithsContainer = document.getElementById("hadiths-container");

// --- 2. MÉMOIRE & LOCALSTORAGE ---
const STORAGE_KEY = "noor_coran_memoire_v1";
let listeSourates = [];
let versets = [];
let indexActuel = 0;
let enLecture = false;
let modeBoucle = false;
let hadithsCharges = [];
const lecteurAudio = new Audio();

function sauvegarderProgression() {
    try {
        const etat = {
            sourate: Number(surahSelect.value) || 1,
            verset: indexActuel,
            recitateur: reciterSelect.value,
            mode: modeSelect.value
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(etat));
    } catch (e) {
        // Ignorer si le stockage est bloqué
    }
}

function chargerProgression() {
    try {
        const brut = localStorage.getItem(STORAGE_KEY);
        return brut ? JSON.parse(brut) : null;
    } catch (e) {
        return null;
    }
}

// --- 3. NAVIGATION ENTRE ONGLETS (CORAN / HADITHS) ---
document.querySelectorAll(".nav-item").forEach(bouton => {
    bouton.addEventListener("click", () => {
        document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".tab-view").forEach(v => v.classList.remove("active"));

        bouton.classList.add("active");
        const cible = bouton.dataset.target;
        document.getElementById(cible).classList.add("active");

        // Charge les hadiths au premier clic sur l'onglet
        if (cible === "tab-hadith" && hadithsCharges.length === 0) {
            chargerHadiths(hadithCollectionSelect.value);
        }
    });
});

// --- 4. CHARGER LES 114 SOURATES ---
async function initialiserApplication() {
    const reponse = await fetch("https://api.alquran.cloud/v1/surah");
    const json = await reponse.json();
    listeSourates = json.data;

    listeSourates.forEach(sourate => {
        const option = document.createElement("option");
        option.value = sourate.number;
        option.textContent = `${sourate.number}. ${sourate.englishName} (${sourate.name}) — ${sourate.numberOfAyahs} v.`;
        surahSelect.appendChild(option);
    });

    // Restaure la dernière session sauvegardée
    const memoire = chargerProgression();
    if (memoire) {
        surahSelect.value = memoire.sourate || 1;
        if (memoire.recitateur) reciterSelect.value = memoire.recitateur;
        if (memoire.mode) modeSelect.value = memoire.mode;

        if (memoire.sourate > 1 || memoire.verset > 0) {
            resumeBadge.hidden = false;
            resumeBadge.textContent = `Reprise : S.${memoire.sourate} V.${memoire.verset + 1}`;
        }
        await chargerSourate(memoire.sourate || 1, memoire.verset || 0, true);
    } else {
        await chargerSourate(1, 0, false);
    }
}

// --- 5. CHARGER UNE SOURATE ---
async function chargerSourate(numeroSourate, versetDeDepart = 0, defilerVersVerset = false) {
    arreterLecture();
    versesContainer.innerHTML = `<p class="loading-text">Chargement de la sourate...</p>`;

    const infoSourate = listeSourates.find(s => s.number === Number(numeroSourate));
    if (infoSourate) {
        surahTitleAr.textContent = infoSourate.name;
        surahTitleFr.textContent = `${infoSourate.number}. ${infoSourate.englishName} • ${infoSourate.numberOfAyahs} versets`;
    }

    const recitateur = reciterSelect.value;
    const url = `https://api.alquran.cloud/v1/surah/${numeroSourate}/editions/${recitateur},fr.hamidullah,fr.leclerc`;

    const reponse = await fetch(url);
    const json = await reponse.json();

    const editionArabe = json.data[0].ayahs;
    const editionTexteFr = json.data[1].ayahs;
    const editionAudioFr = json.data[2].ayahs;

    versets = editionArabe.map((v, i) => ({
        numero: v.numberInSurah,
        texteAr: v.text,
        texteFr: editionTexteFr[i].text,
        audioAr: v.audio,
        audioFr: editionAudioFr[i].audio
    }));

    indexActuel = Math.min(versetDeDepart, versets.length - 1);
    afficherVersets();
    surlignerVerset(indexActuel, defilerVersVerset);
    sauvegarderProgression();
}

function afficherVersets() {
    versesContainer.innerHTML = "";

    versets.forEach((verset, index) => {
        const carte = document.createElement("div");
        carte.className = "verse-card";
        carte.id = `verse-${index}`;

        carte.innerHTML = `
            <div class="verse-header">
                <span class="verse-number">Verset ${verset.numero}</span>
                <span class="verse-playing-tag" id="tag-${index}"></span>
            </div>
            <p class="arabic-text">${verset.texteAr}</p>
            <p class="french-text">${verset.texteFr}</p>
        `;

        carte.addEventListener("click", () => {
            jouerVerset(index, "ar");
        });

        versesContainer.appendChild(carte);
    });
}

function surlignerVerset(index, defiler = true) {
    document.querySelectorAll(".verse-card").forEach(c => c.classList.remove("active"));
    document.querySelectorAll(".verse-playing-tag").forEach(t => t.textContent = "");

    const carteActive = document.getElementById(`verse-${index}`);
    if (carteActive) {
        carteActive.classList.add("active");
        if (defiler) {
            carteActive.scrollIntoView({ behavior: "smooth", block: "center" });
        }
    }
}

// --- 6. LECTURE AUDIO ALTERNÉE + BOUCLE ---
function jouerVerset(index, langue = "ar") {
    if (index < 0 || index >= versets.length) {
        arreterLecture();
        return;
    }

    lecteurAudio.pause();
    window.speechSynthesis.cancel();

    indexActuel = index;
    enLecture = true;
    btnPlay.textContent = "⏸ Pause";
    sauvegarderProgression();

    surlignerVerset(index, true);
    const tagActif = document.getElementById(`tag-${index}`);
    const verset = versets[index];

    if (langue === "ar") {
        statusBadge.textContent = `S.${surahSelect.value} V.${verset.numero} • Arabe`;
        if (tagActif) tagActif.textContent = "🔊 Récitation arabe...";
        lecteurAudio.src = verset.audioAr;
    } else {
        statusBadge.textContent = `S.${surahSelect.value} V.${verset.numero} • Français`;
        if (tagActif) tagActif.textContent = "🇫🇷 Traduction française...";
        lecteurAudio.src = verset.audioFr;
    }

    lecteurAudio.play().catch(() => {
        if (langue === "fr") {
            lireAvecVoixNavigateur(verset.texteFr, () => passerALaSuite(index, "fr"));
        }
    });

    lecteurAudio.onended = () => {
        if (!enLecture) return;
        passerALaSuite(index, langue);
    };

    lecteurAudio.onerror = () => {
        if (langue === "fr") {
            lireAvecVoixNavigateur(verset.texteFr, () => passerALaSuite(index, "fr"));
        }
    };
}

function passerALaSuite(index, langueTerminee) {
    if (langueTerminee === "ar" && modeSelect.value === "ar-fr") {
        jouerVerset(index, "fr");
    } else if (modeBoucle) {
        // Répète le même verset en boucle
        jouerVerset(index, "ar");
    } else if (index + 1 < versets.length) {
        jouerVerset(index + 1, "ar");
    } else {
        arreterLecture();
        statusBadge.textContent = "Sourate terminée";
    }
}

function lireAvecVoixNavigateur(texte, callbackFin) {
    const synthese = new SpeechSynthesisUtterance(texte);
    synthese.lang = "fr-FR";
    synthese.onend = callbackFin;
    window.speechSynthesis.speak(synthese);
}

function arreterLecture() {
    enLecture = false;
    lecteurAudio.pause();
    lecteurAudio.onended = null;
    window.speechSynthesis.cancel();
    btnPlay.textContent = "▶ Lecture";
    statusBadge.textContent = `Verset ${indexActuel + 1} prêt`;
}

// --- 7. ÉVÉNEMENTS LECTEUR CORAN ---
btnPlay.addEventListener("click", () => {
    if (enLecture) arreterLecture();
    else jouerVerset(indexActuel, "ar");
});

btnPrev.addEventListener("click", () => {
    jouerVerset(Math.max(0, indexActuel - 1), "ar");
});

btnNext.addEventListener("click", () => {
    jouerVerset(Math.min(versets.length - 1, indexActuel + 1), "ar");
});

btnRepeat.addEventListener("click", () => {
    modeBoucle = !modeBoucle;
    btnRepeat.classList.toggle("active", modeBoucle);
    btnRepeat.textContent = modeBoucle ? "🔁 Boucle : On" : "🔁 Boucle : Off";
});

surahSelect.addEventListener("change", () => {
    resumeBadge.hidden = true;
    chargerSourate(surahSelect.value, 0, false);
});

reciterSelect.addEventListener("change", () => {
    const etaitEnLecture = enLecture;
    const versetSauvegarde = indexActuel;
    chargerSourate(surahSelect.value, versetSauvegarde, false).then(() => {
        if (etaitEnLecture) jouerVerset(versetSauvegarde, "ar");
    });
});

modeSelect.addEventListener("change", sauvegarderProgression);

// --- 8. SECTION HADITHS (ARABE + FRANÇAIS) ---
async function chargerHadiths(collection = "nawawi") {
    hadithsContainer.innerHTML = `<p class="loading-text">Chargement des Hadiths...</p>`;
    hadithSpotlight.hidden = true;

    try {
        const [repFr, repAr] = await Promise.all([
            fetch(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/fra-${collection}.min.json`),
            fetch(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/ara-${collection}.min.json`)
        ]);

        const dataFr = await repFr.json();
        const dataAr = await repAr.json();

        const mapArabe = new Map();
        dataAr.hadiths.forEach(h => mapArabe.set(h.hadithnumber, h.text));

        hadithsCharges = dataFr.hadiths
            .filter(h => h.text && h.text.trim().length > 0)
            .map(h => ({
                numero: h.hadithnumber,
                texteFr: h.text,
                texteAr: mapArabe.get(h.hadithnumber) || ""
            }));

        afficherHadiths(hadithsCharges);
    } catch (erreur) {
        hadithsContainer.innerHTML = `<p class="loading-text">Impossible de charger le recueil pour le moment. Vérifie ta connexion.</p>`;
    }
}

function afficherHadiths(liste) {
    hadithsContainer.innerHTML = "";

    if (liste.length === 0) {
        hadithsContainer.innerHTML = `<p class="loading-text">Aucun Hadith ne correspond à ta recherche.</p>`;
        return;
    }

    liste.forEach(hadith => {
        const carte = document.createElement("div");
        carte.className = "hadith-card";
        carte.innerHTML = `
            <div class="verse-header">
                <span class="verse-number">Hadith #${hadith.numero}</span>
                <span class="hadith-tag">${hadithCollectionSelect.options[hadithCollectionSelect.selectedIndex].text}</span>
            </div>
            ${hadith.texteAr ? `<p class="arabic-text">${hadith.texteAr}</p>` : ""}
            <p class="french-text">${hadith.texteFr}</p>
        `;
        hadithsContainer.appendChild(carte);
    });
}

hadithCollectionSelect.addEventListener("change", () => {
    hadithSearchInput.value = "";
    chargerHadiths(hadithCollectionSelect.value);
});

hadithSearchInput.addEventListener("input", () => {
    const motCle = hadithSearchInput.value.toLowerCase().trim();
    const filtres = hadithsCharges.filter(h =>
        h.texteFr.toLowerCase().includes(motCle) || String(h.numero).includes(motCle)
    );
    afficherHadiths(filtres);
});

btnRandomHadith.addEventListener("click", () => {
    if (hadithsCharges.length === 0) return;
    const aleatoire = hadithsCharges[Math.floor(Math.random() * hadithsCharges.length)];
    hadithSpotlight.hidden = false;
    hadithSpotlight.innerHTML = `
        <div class="verse-header">
            <span class="verse-number">✨ Hadith #${aleatoire.numero}</span>
            <span class="hadith-tag">Sélection aléatoire</span>
        </div>
        ${aleatoire.texteAr ? `<p class="arabic-text">${aleatoire.texteAr}</p>` : ""}
        <p class="french-text">${aleatoire.texteFr}</p>
    `;
});

// Lancement initial
initialiserApplication();