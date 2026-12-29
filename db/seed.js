const { getDb, classifyResult } = require('../src/db/database');

const FIRST_NAMES_F = [
  'Camille', 'Inès', 'Léa', 'Chloé', 'Manon', 'Sarah', 'Jade', 'Louise', 'Alice', 'Lina',
  'Emma', 'Zoé', 'Clara', 'Juliette', 'Romane', 'Eva', 'Margaux', 'Anaïs', 'Océane', 'Pauline',
  'Amélie', 'Nadia', 'Salma', 'Yasmine', 'Sofia'
];

const FIRST_NAMES_M = [
  'Lucas', 'Thomas', 'Hugo', 'Léo', 'Gabriel', 'Arthur', 'Louis', 'Raphaël', 'Nathan', 'Enzo',
  'Jules', 'Adam', 'Maxime', 'Antoine', 'Alexandre', 'Paul', 'Victor', 'Mohamed', 'Youssef', 'Karim',
  'Mehdi', 'Sébastien', 'Julien', 'Nicolas', 'Romain'
];

const LAST_NAMES = [
  'Martin', 'Bernard', 'Thomas', 'Petit', 'Robert', 'Richard', 'Durand', 'Dubois', 'Moreau', 'Laurent',
  'Simon', 'Michel', 'Lefebvre', 'Leroy', 'Roux', 'David', 'Bertrand', 'Morel', 'Fournier', 'Girard',
  'Bonnet', 'Dupont', 'Lambert', 'Fontaine', 'Rousseau', 'Vincent', 'Muller', 'Lefèvre', 'Faure', 'André',
  'Mercier', 'Blanc', 'Guérin', 'Boyer', 'Garnier', 'Chevalier', 'François', 'Legrand', 'Gauthier', 'Garcia',
  'Perrin', 'Robin', 'Clément', 'Morin', 'Nicolas', 'Henry', 'Roussel', 'Mathieu', 'Gautier', 'Masson'
];

const ANALYSIS_TITLES_FR = [
  'Bilan sanguin annuel',
  'Contrôle glycémique et lipidique',
  'Bilan hématologique et martial',
  'Bilan thyroïdien et vitaminique',
  'Bilan métabolique complet',
  'Suivi rénal et métabolique'
];

function seedDatabase(db, { force = false } = {}) {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (existing.count > 0 && !force) {
    return { seeded: false, reason: 'Database already contains data' };
  }

  if (force) {
    db.exec(`
      DELETE FROM analysis_stage_events;
      DELETE FROM notes;
      DELETE FROM attachments;
      DELETE FROM analysis_results;
      DELETE FROM reference_ranges;
      DELETE FROM medical_analyses;
      DELETE FROM analysis_parameters;
      DELETE FROM laboratories;
      DELETE FROM users;
    `);
  }

  const insertUser = db.prepare(
    'INSERT INTO users (full_name, sex, birth_date, email, is_sample) VALUES (?, ?, ?, ?, 0)'
  );

  const insertLab = db.prepare(
    'INSERT INTO laboratories (name, address, phone, website, notes) VALUES (?, ?, ?, ?, ?)'
  );
  const labId = insertLab.run(
    'Laboratoire BioMed Central',
    '120 Avenue de la Santé, 75013 Paris',
    '+33 1 42 68 55 00',
    'https://biomed.example.fr',
    'Laboratoire de biologie médicale.'
  ).lastInsertRowid;

  const insertParam = db.prepare(
    'INSERT INTO analysis_parameters (code, name, category, default_unit, description) VALUES (?, ?, ?, ?, ?)'
  );
  const params = {
    GLU: insertParam.run('GLU', 'Glycémie à jeun', 'Métabolisme', 'mg/dL', 'Taux de glucose sanguin à jeun').lastInsertRowid,
    CHOL: insertParam.run('CHOL', 'Cholestérol total', 'Bilan lipidique', 'mg/dL', 'Cholestérol sérique total').lastInsertRowid,
    HDL: insertParam.run('HDL', 'Cholestérol HDL', 'Bilan lipidique', 'mg/dL', 'Lipoprotéines de haute densité').lastInsertRowid,
    LDL: insertParam.run('LDL', 'Cholestérol LDL', 'Bilan lipidique', 'mg/dL', 'Lipoprotéines de basse densité').lastInsertRowid,
    HGB: insertParam.run('HGB', 'Hémoglobine', 'Hématologie', 'g/dL', 'Protéine de transport de l’oxygène').lastInsertRowid,
    HBA1C: insertParam.run('HBA1C', 'HbA1c', 'Métabolisme', '%', 'Hémoglobine glyquée (moyenne sur 3 mois)').lastInsertRowid,
    FERR: insertParam.run('FERR', 'Ferritine', 'Bilan martial', 'ng/mL', 'Réserve en fer').lastInsertRowid,
    TSH: insertParam.run('TSH', 'TSH', 'Thyroïde', 'mIU/L', 'Hormone thyréostimulante').lastInsertRowid,
    VITD: insertParam.run('VITD', 'Vitamine D (25-OH)', 'Vitamines', 'ng/mL', '25-hydroxyvitamine D').lastInsertRowid,
    CREAT: insertParam.run('CREAT', 'Créatinine', 'Fonction rénale', 'mg/dL', 'Marqueur de filtration rénale').lastInsertRowid
  };

  const insertRange = db.prepare(`
    INSERT INTO reference_ranges
      (parameter_id, laboratory_id, sex, age_min, age_max, condition_label, min_value, max_value, unit, source_note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertRange.run(params.GLU, labId, 'Any', 18, 120, 'À jeun', 70, 99, 'mg/dL', 'Norme adulte à jeun');
  insertRange.run(params.CHOL, labId, 'Any', 18, 120, 'Standard', 120, 200, 'mg/dL', 'Norme cholestérol total');
  insertRange.run(params.HDL, labId, 'F', 18, 120, 'Standard', 50, 90, 'mg/dL', 'Norme HDL femme adulte');
  insertRange.run(params.HDL, labId, 'M', 18, 120, 'Standard', 40, 80, 'mg/dL', 'Norme HDL homme adulte');
  insertRange.run(params.LDL, labId, 'Any', 18, 120, 'Standard', 50, 129, 'mg/dL', 'Norme LDL optimale');
  insertRange.run(params.HGB, labId, 'F', 18, 120, 'Standard', 12.0, 15.5, 'g/dL', 'Norme hémoglobine femme adulte');
  insertRange.run(params.HGB, labId, 'M', 18, 120, 'Standard', 13.5, 17.5, 'g/dL', 'Norme hémoglobine homme adulte');
  insertRange.run(params.HBA1C, labId, 'Any', 18, 120, 'Standard', 4.0, 5.6, '%', 'Norme HbA1c standard');
  insertRange.run(params.FERR, labId, 'F', 18, 50, 'Préménopause', 15, 150, 'ng/mL', 'Norme ferritine femme adulte');
  insertRange.run(params.FERR, labId, 'M', 18, 120, 'Standard', 30, 300, 'ng/mL', 'Norme ferritine homme adulte');
  insertRange.run(params.TSH, labId, 'Any', 18, 120, 'Standard', 0.4, 4.0, 'mIU/L', 'Norme TSH adulte');
  insertRange.run(params.VITD, labId, 'Any', 18, 120, 'Standard', 30, 100, 'ng/mL', 'Statut suffisant en vitamine D');
  insertRange.run(params.CREAT, labId, 'F', 18, 120, 'Standard', 0.6, 1.1, 'mg/dL', 'Norme créatinine femme adulte');
  insertRange.run(params.CREAT, labId, 'M', 18, 120, 'Standard', 0.7, 1.3, 'mg/dL', 'Norme créatinine homme adulte');

  const insertAnalysis = db.prepare(`
    INSERT INTO medical_analyses (user_id, laboratory_id, title, analysis_date, summary_notes, tracking_code, workflow_stage, stage_updated_at, is_sample)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
  `);
  const insertStageEvent = db.prepare(`
    INSERT INTO analysis_stage_events (analysis_id, stage, note, occurred_at)
    VALUES (?, ?, ?, ?)
  `);
  const insertResult = db.prepare(`
    INSERT INTO analysis_results (analysis_id, parameter_id, measured_value, unit, ref_min, ref_max, status, notes, measured_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertNote = db.prepare(
    'INSERT INTO notes (analysis_id, result_id, author_label, content) VALUES (?, ?, ?, ?)'
  );

  function addResult(analysisId, paramId, value, unit, min, max, date, notes = null) {
    const status = classifyResult(value, min, max);
    return insertResult.run(analysisId, paramId, value, unit, min, max, status, notes, date).lastInsertRowid;
  }

  function addStageHistory(analysisId, stage, dateStr) {
    insertStageEvent.run(
      analysisId,
      'pre-analytic',
      'Dossier enregistré à l’accueil et prélèvement étiqueté.',
      `${dateStr} 08:20:00`
    );
    if (stage === 'analytic' || stage === 'post-analytic') {
      insertStageEvent.run(
        analysisId,
        'analytic',
        'Échantillon pris en charge sur automate de laboratoire.',
        `${dateStr} 10:35:00`
      );
    }
    if (stage === 'post-analytic') {
      insertStageEvent.run(
        analysisId,
        'post-analytic',
        'Validation biologique effectuée ; compte rendu disponible.',
        `${dateStr} 14:45:00`
      );
    }
  }

  // Generate 50 French patients with varied workflow stages and Normal / Low / High results
  const dates = ['2026-02-14', '2026-05-19', '2026-08-22', '2026-10-15', '2026-12-12', '2026-12-29'];
  const stageCycle = ['post-analytic', 'post-analytic', 'analytic', 'pre-analytic'];

  for (let i = 0; i < 50; i++) {
    const isFemale = i % 2 === 0;
    const firstName = isFemale
      ? FIRST_NAMES_F[i % FIRST_NAMES_F.length]
      : FIRST_NAMES_M[i % FIRST_NAMES_M.length];
    const lastName = LAST_NAMES[i % LAST_NAMES.length];
    const sex = isFemale ? 'F' : 'M';
    const birthYear = 1958 + ((i * 3) % 45);
    const birthMonth = String(1 + (i % 12)).padStart(2, '0');
    const birthDay = String(1 + ((i * 5) % 28)).padStart(2, '0');
    const email = `${firstName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}.${lastName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}${i + 1}@exemple.fr`;

    const userId = insertUser.run(
      `${firstName} ${lastName}`,
      sex,
      `${birthYear}-${birthMonth}-${birthDay}`,
      email
    ).lastInsertRowid;

    // Patient 1 gets full 5-point historical series + standard demo codes for seamless testing
    if (i === 0) {
      const p1Dates = ['2026-01-18', '2026-04-10', '2026-07-15', '2026-10-08', '2026-12-12'];
      const p1Codes = ['LAB-2026-1001', 'LAB-2026-1002', 'LAB-2026-1003', 'LAB-2026-1004', 'LAB-2026-1005'];
      const gluSeries = [92, 96, 89, 94, 104];
      const cholSeries = [214, 205, 198, 194, 188];
      const hgbSeries = [12.4, 12.1, 11.4, 12.6, 13.1];
      const vitdSeries = [22, 28, 36, 35, 34];

      let lastAnalysisId = null;
      for (let k = 0; k < p1Dates.length; k++) {
        const d = p1Dates[k];
        const aid = insertAnalysis.run(
          userId,
          labId,
          ANALYSIS_TITLES_FR[k % ANALYSIS_TITLES_FR.length],
          d,
          'Prélèvement sanguin à jeun effectué le matin.',
          p1Codes[k],
          'post-analytic',
          `${d} 14:45:00`
        ).lastInsertRowid;
        lastAnalysisId = aid;
        addStageHistory(aid, 'post-analytic', d);
        addResult(aid, params.GLU, gluSeries[k], 'mg/dL', 70, 99, d, gluSeries[k] > 99 ? 'Légèrement au-dessus de la norme' : null);
        addResult(aid, params.CHOL, cholSeries[k], 'mg/dL', 120, 200, d);
        addResult(aid, params.HDL, 58 + k, 'mg/dL', 50, 90, d);
        addResult(aid, params.LDL, 134 - k * 5, 'mg/dL', 50, 129, d);
        addResult(aid, params.HGB, hgbSeries[k], 'g/dL', 12.0, 15.5, d);
        addResult(aid, params.VITD, vitdSeries[k], 'ng/mL', 30, 100, d);
        addResult(aid, params.TSH, 2.1 + k * 0.1, 'mIU/L', 0.4, 4.0, d);
      }
      insertNote.run(lastAnalysisId, null, firstName, 'À revoir lors de la prochaine consultation.');

      // Two active in-progress analyses for quick tracker testing
      const aAnalytic = insertAnalysis.run(
        userId,
        labId,
        'Bilan thyroïdien et vitaminique',
        '2026-12-29',
        'Échantillon en cours d’analyse sur automate.',
        'LAB-2026-2041',
        'analytic',
        '2026-12-29 10:35:00'
      ).lastInsertRowid;
      addStageHistory(aAnalytic, 'analytic', '2026-12-29');

      const aPre = insertAnalysis.run(
        userId,
        labId,
        'Contrôle glycémique et lipidique',
        '2026-12-29',
        'Prélèvement enregistré à l’accueil.',
        'LAB-2026-2099',
        'pre-analytic',
        '2026-12-29 08:20:00'
      ).lastInsertRowid;
      addStageHistory(aPre, 'pre-analytic', '2026-12-29');
      continue;
    }

    // Patients 2..50: each gets 1 or 2 analyses with varied stages & Normal/Low/High values
    const stage = stageCycle[i % stageCycle.length];
    const dateStr = stage === 'post-analytic' ? dates[i % (dates.length - 1)] : '2026-12-29';
    const trackingCode = `LAB-2026-${String(4000 + i)}`;
    const title = ANALYSIS_TITLES_FR[i % ANALYSIS_TITLES_FR.length];

    const analysisId = insertAnalysis.run(
      userId,
      labId,
      title,
      dateStr,
      stage === 'post-analytic'
        ? 'Bilan biologique complet validé par le biologiste.'
        : stage === 'analytic'
        ? 'Analyse en cours de traitement technique au laboratoire.'
        : 'Dossier patient enregistré, échantillon en attente d’analyse.',
      trackingCode,
      stage,
      `${dateStr} ${stage === 'post-analytic' ? '14:45:00' : stage === 'analytic' ? '10:35:00' : '08:20:00'}`
    ).lastInsertRowid;

    addStageHistory(analysisId, stage, dateStr);

    if (stage === 'post-analytic') {
      // Deterministic mix of Normal, Low, and High results
      const gluVal = i % 5 === 0 ? 108 + (i % 15) : i % 7 === 0 ? 64 : 84 + (i % 14);
      const cholVal = i % 4 === 0 ? 215 + (i % 25) : 160 + (i % 35);
      const hgbMin = isFemale ? 12.0 : 13.5;
      const hgbMax = isFemale ? 15.5 : 17.5;
      const hgbVal = i % 6 === 0 ? Number((hgbMin - 0.8).toFixed(1)) : Number((hgbMin + 1.1 + (i % 2)).toFixed(1));
      const vitdVal = i % 3 === 0 ? 21 + (i % 7) : 36 + (i % 30);
      const tshVal = i % 9 === 0 ? 4.8 : Number((1.2 + (i % 20) * 0.1).toFixed(1));

      addResult(analysisId, params.GLU, gluVal, 'mg/dL', 70, 99, dateStr);
      addResult(analysisId, params.CHOL, cholVal, 'mg/dL', 120, 200, dateStr);
      addResult(analysisId, params.HGB, hgbVal, 'g/dL', hgbMin, hgbMax, dateStr);
      addResult(analysisId, params.VITD, vitdVal, 'ng/mL', 30, 100, dateStr);
      addResult(analysisId, params.TSH, tshVal, 'mIU/L', 0.4, 4.0, dateStr);
    }
  }

  return { seeded: true, patientsCount: 50 };
}

if (require.main === module) {
  const db = getDb();
  const force = process.argv.includes('--force');
  const res = seedDatabase(db, { force });
  console.log('Seed result:', res);
}

module.exports = { seedDatabase };
