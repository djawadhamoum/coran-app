// --- 1. SÉLECTION DES ÉLÉMENTS ---
const surahSelect = document.getElementById("surah-select");
const reciterSelect = document.getElementById("reciter-select");
const modeSelect = document.getElementById("mode-select");
const versesContainer = document.getElementById("verses-container");

const btnPlay = document.getElementById("btn-play");
const btnPrev = document.getElementById("btn-prev");
const btnNext = document.getElementById("btn-next");
const statusBadge = document.getElementById("status-badge");

// --- 2. MÉMOIRE DU LECTEUR ---
let versets = [];
let indexActuel = 0;
let enLecture = false;
const lecteurAudio = new Audio();

// --- 3. CHARGER LA LISTE DES 114 SOURATES ---
async function chargerListeSourates() {
    const reponse = await fetch("https://api.alquran.cloud/v1/surah");
    const json = await reponse.json();

    json.data.forEach(sourate => {
        const option = document.createElement("option");
        option.value = sourate.number;
        option.textContent = `${sourate.number}. ${sourate.englishName} (${sourate.name}) — ${sourate.numberOfAyahs} versets`;
        surahSelect.appendChild(option);
    });

    // Charge Al-Fatiha (Sourate 1) au démarrage
    chargerSourate(1);
}

// --- 4. CHARGER UNE SOURATE (ARABE + TEXTE FR + AUDIO FR) ---
async function chargerSourate(numeroSourate, versetDeDepart = 0) {
    arreterLecture();
    versesContainer.innerHTML = `<p class="loading-text">Chargement de la sourate en cours...</p>`;

    const recitateur = reciterSelect.value;
    // On demande en une seule requête : le récitateur arabe + la traduction texte FR + l'audio FR (Youssouf Leclerc)
    const url = `https://api.alquran.cloud/v1/surah/${numeroSourate}/editions/${recitateur},fr.hamidullah,fr.leclerc`;

    const reponse = await fetch(url);
    const json = await reponse.json();

    const editionArabe = json.data[0].ayahs;
    const editionTexteFr = json.data[1].ayahs;
    const editionAudioFr = json.data[2].ayahs;

    // On fusionne les 3 sources verset par verset
    versets = editionArabe.map((v, i) => ({
        numero: v.numberInSurah,
        texteAr: v.text,
        texteFr: editionTexteFr[i].text,
        audioAr: v.audio,
        audioFr: editionAudioFr[i].audio
    }));

    indexActuel = versetDeDepart;
    afficherVersets();
}

// --- 5. AFFICHER LES VERSETS À L'ÉCRAN ---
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

        // Cliquer sur un verset lance la lecture directement à cet endroit
        carte.addEventListener("click", () => {
            jouerVerset(index, "ar");
        });

        versesContainer.appendChild(carte);
    });
}

// --- 6. LOGIQUE DE LECTURE ALTERNÉE (ARABE -> FRANÇAIS) ---
function jouerVerset(index, langue = "ar") {
    if (index < 0 || index >= versets.length) {
        arreterLecture();
        return;
    }

    // Nettoyage d'éventuelles voix précédentes
    lecteurAudio.pause();
    window.speechSynthesis.cancel();

    indexActuel = index;
    enLecture = true;
    btnPlay.textContent = "⏸ Pause";

    // Mise à jour visuelle de la carte active
    document.querySelectorAll(".verse-card").forEach(c => c.classList.remove("active"));
    document.querySelectorAll(".verse-playing-tag").forEach(t => t.textContent = "");

    const carteActive = document.getElementById(`verse-${index}`);
    const tagActif = document.getElementById(`tag-${index}`);
    if (carteActive) {
        carteActive.classList.add("active");
        carteActive.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    const verset = versets[index];

    if (langue === "ar") {
        statusBadge.textContent = `Verset ${verset.numero} — Arabe`;
        if (tagActif) tagActif.textContent = "🔊 Récitation arabe...";
        lecteurAudio.src = verset.audioAr;
    } else {
        statusBadge.textContent = `Verset ${verset.numero} — Français`;
        if (tagActif) tagActif.textContent = "🇫🇷 Traduction française...";
        lecteurAudio.src = verset.audioFr;
    }

    lecteurAudio.play().catch(() => {
        // Si l'audio MP3 français rencontre un souci, la voix du navigateur prend le relais
        if (langue === "fr") {
            lireAvecVoixNavigateur(verset.texteFr, () => passerALaSuite(index, "fr"));
        }
    });

    // Quand l'audio actuel se termine, on décide quoi faire ensuite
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
    // Si on vient de finir l'arabe ET que le mode alterné est choisi -> on lit le français du même verset
    if (langueTerminee === "ar" && modeSelect.value === "ar-fr") {
        jouerVerset(index, "fr");
    } else {
        // Sinon, on passe au verset suivant en arabe
        if (index + 1 < versets.length) {
            jouerVerset(index + 1, "ar");
        } else {
            arreterLecture();
            statusBadge.textContent = "Sourate terminée";
        }
    }
}

// Secours vocal intégré au navigateur si un fichier audio FR manque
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
    statusBadge.textContent = "En pause";
}

// --- 7. ÉVÉNEMENTS DES BOUTONS ET MENUS ---
btnPlay.addEventListener("click", () => {
    if (enLecture) {
        arreterLecture();
    } else {
        jouerVerset(indexActuel, "ar");
    }
});

btnPrev.addEventListener("click", () => {
    jouerVerset(Math.max(0, indexActuel - 1), "ar");
});

btnNext.addEventListener("click", () => {
    jouerVerset(Math.min(versets.length - 1, indexActuel + 1), "ar");
});

surahSelect.addEventListener("change", () => {
    chargerSourate(surahSelect.value, 0);
});

reciterSelect.addEventListener("change", () => {
    const etaitEnLecture = enLecture;
    const versetSauvegarde = indexActuel;
    chargerSourate(surahSelect.value, versetSauvegarde).then(() => {
        if (etaitEnLecture) jouerVerset(versetSauvegarde, "ar");
    });
});

// Lancement initial
chargerListeSourates();