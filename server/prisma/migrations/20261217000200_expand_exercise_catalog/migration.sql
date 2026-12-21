BEGIN;

INSERT INTO "equipment" ("key", "name", "recognition_description") VALUES
    ('pull-up-bar', 'Турник', 'Fixed overhead pull-up bar on wall or frame, no assisted knee platform.'),
    ('jump-rope', 'Скакалка', 'Long thin flexible cord with two handheld grips.'),
    ('hyperextension-bench', 'Скамья для гиперэкстензии', 'Angled Roman chair, hip pads, fixed footplate and ankle restraints.'),
    ('shoulder-press-machine', 'Тренажёр для жима на плечи', 'Seated press with backrest and rigid levers rising overhead from shoulder-level handles.'),
    ('preacher-curl-machine', 'Тренажёр Скотта', 'Seated biceps curl station with a sloped upper-arm pad and pivoting handle or weight lever.'),
    ('seated-calf-raise-machine', 'Тренажёр для икр сидя', 'Low seat, pads above knees and foot platform below toes; lever lifts thigh pads.'),
    ('hip-adduction', 'Тренажёр для сведения ног', 'Seat and two moving pads on inner thighs pushed inward; dual machines may have reversible pads.'),
    ('elliptical-machine', 'Эллиптический тренажёр', 'Two long foot pedals on elliptical rails with long reciprocating handles and flywheel.'),
    ('stepmill-machine', 'Лестничный тренажёр', 'Powered revolving staircase with several full-width moving steps and handrails.'),
    ('squat-rack', 'Стойка для приседаний', 'Pair of uprights or power cage with adjustable hooks and safety bars for a free barbell.'),
    ('step-platform', 'Степ-платформа', 'Stable low rectangular aerobic step, riser or plyometric platform with flat top.'),
    ('incline-bench', 'Наклонная или регулируемая скамья', 'Padded exercise bench with visibly inclined or near-upright adjustable backrest.')
ON CONFLICT ("key") DO NOTHING;

CREATE TEMP TABLE expanded_exercise_catalog (
    catalog_key TEXT PRIMARY KEY,
    name TEXT,
    description TEXT,
    instructions TEXT,
    difficulty TEXT,
    measurement_type TEXT,
    muscles TEXT[],
    equipment_keys TEXT[]
) ON COMMIT DROP;

-- The comments identify the original ExerciseDB GIFs, stored locally under catalog_key.gif.
INSERT INTO expanded_exercise_catalog VALUES
    ('barbell-bench-press', 'Жим штанги лёжа', 'Упражнение для грудных мышц.', 'Лягте на скамью, поставьте стопы на пол. Плавно опустите гриф к груди и выжмите вверх, сохраняя устойчивое положение корпуса.', 'intermediate', 'weight_reps', ARRAY['Грудные мышцы', 'Трицепс', 'Плечи']::TEXT[], ARRAY['barbell', 'bench-press-bench']::TEXT[]), -- 0025-EIeI8Vf.gif
    ('barbell-incline-bench-press', 'Жим штанги на наклонной скамье', 'Упражнение для грудных мышц.', 'Лягте на наклонную скамью. Опустите гриф к верхней части груди и плавно выжмите его вверх.', 'intermediate', 'weight_reps', ARRAY['Грудные мышцы', 'Трицепс', 'Плечи']::TEXT[], ARRAY['barbell', 'incline-bench']::TEXT[]), -- 0047-3TZduzM.gif
    ('dumbbell-incline-bench-press', 'Жим гантелей на наклонной скамье', 'Упражнение для грудных мышц.', 'Обопритесь на наклонную спинку. Опустите гантели по сторонам груди и плавно поднимите их.', 'intermediate', 'weight_reps', ARRAY['Грудные мышцы', 'Трицепс', 'Плечи']::TEXT[], ARRAY['dumbbell', 'incline-bench']::TEXT[]), -- 0314-ns0SIbU.gif
    ('dumbbell-fly', 'Разведение гантелей лёжа', 'Упражнение для грудных мышц.', 'Лягте на скамью, слегка согните локти. Разведите гантели в стороны в комфортной амплитуде и сведите их над грудью.', 'intermediate', 'weight_reps', ARRAY['Грудные мышцы', 'Плечи']::TEXT[], ARRAY['dumbbell', 'bench-press-bench']::TEXT[]), -- 0308-yz9nUhF.gif
    ('smith-bench-press', 'Жим лёжа в тренажёре Смита', 'Упражнение для грудных мышц.', 'Поставьте скамью под грифом и настройте ограничители. Опустите гриф к груди, выжмите вверх и верните на фиксаторы.', 'intermediate', 'weight_reps', ARRAY['Грудные мышцы', 'Трицепс', 'Плечи']::TEXT[], ARRAY['smith-machine', 'bench-press-bench']::TEXT[]), -- 0748-trqKQv2.gif
    ('kneeling-push-up', 'Отжимания с колен', 'Упражнение для грудных мышц.', 'Упритесь ладонями и коленями в пол. Сохраняйте прямую линию от плеч до колен, плавно сгибайте и выпрямляйте руки.', 'beginner', 'reps', ARRAY['Грудные мышцы', 'Трицепс', 'Плечи']::TEXT[], ARRAY[]::TEXT[]), -- 3211-ZOuKWir.gif
    ('wall-push-up', 'Отжимания от стены', 'Упражнение для грудных мышц.', 'Поставьте ладони на стену на уровне груди. Согните локти, приблизьте корпус к стене и вернитесь в исходное положение.', 'beginner', 'reps', ARRAY['Грудные мышцы', 'Трицепс', 'Плечи']::TEXT[], ARRAY[]::TEXT[]), -- 0659-LEH9jxP.gif
    ('dumbbell-seated-shoulder-press', 'Жим гантелей сидя', 'Упражнение для мышц плеч.', 'Сядьте с опорой спины. Начните с гантелями на уровне плеч, выжмите их вверх и плавно опустите.', 'intermediate', 'weight_reps', ARRAY['Плечи', 'Трицепс']::TEXT[], ARRAY['dumbbell', 'incline-bench']::TEXT[]), -- 0405-znQUdHY.gif
    ('dumbbell-lateral-raise', 'Подъём гантелей через стороны', 'Упражнение для мышц плеч.', 'Держите гантели у бёдер, локти слегка согнуты. Поднимите руки через стороны до уровня плеч и плавно опустите.', 'beginner', 'weight_reps', ARRAY['Плечи']::TEXT[], ARRAY['dumbbell']::TEXT[]), -- 0334-DsgkuIt.gif
    ('dumbbell-front-raise', 'Подъём гантелей перед собой', 'Упражнение для мышц плеч.', 'Поднимайте гантели перед корпусом до уровня плеч, избегая раскачивания. Медленно вернитесь в исходное положение.', 'beginner', 'weight_reps', ARRAY['Плечи']::TEXT[], ARRAY['dumbbell']::TEXT[]), -- 0310-3eGE2JC.gif
    ('dumbbell-reverse-fly', 'Разведение гантелей в наклоне', 'Упражнение для мышц плеч.', 'Лягте грудью на наклонную скамью. Слегка согните локти, разведите гантели в стороны и контролируемо опустите.', 'intermediate', 'weight_reps', ARRAY['Плечи', 'Мышцы спины']::TEXT[], ARRAY['dumbbell', 'incline-bench']::TEXT[]), -- 0383-EAs3xL9.gif
    ('cable-lateral-raise', 'Подъём руки через сторону в кроссовере', 'Упражнение для мышц плеч.', 'Возьмите рукоять нижнего блока, встаньте боком к стойке. Поднимите руку через сторону до уровня плеча и плавно опустите.', 'intermediate', 'weight_reps', ARRAY['Плечи']::TEXT[], ARRAY['cable-crossover']::TEXT[]), -- 0178-goJ6ezq.gif
    ('dumbbell-biceps-curl', 'Сгибание рук с гантелями', 'Упражнение для бицепса.', 'Держите локти рядом с корпусом. Согните руки, затем плавно опустите гантели без раскачивания.', 'beginner', 'weight_reps', ARRAY['Бицепс']::TEXT[], ARRAY['dumbbell']::TEXT[]), -- 0294-NbVPDMW.gif
    ('dumbbell-hammer-curl', 'Молотковые сгибания', 'Упражнение для бицепса.', 'Держите гантели нейтральным хватом. Согните локти, сохраняя кисти в исходном положении, и плавно опустите гантели.', 'beginner', 'weight_reps', ARRAY['Бицепс']::TEXT[], ARRAY['dumbbell']::TEXT[]), -- 0313-slDvUAU.gif
    ('barbell-curl', 'Подъём штанги на бицепс', 'Упражнение для бицепса.', 'Возьмите гриф хватом снизу. Сгибайте локти без движения корпуса, затем плавно опустите штангу.', 'beginner', 'weight_reps', ARRAY['Бицепс']::TEXT[], ARRAY['barbell']::TEXT[]), -- 0031-25GPyDY.gif
    ('cable-curl', 'Сгибание рук на нижнем блоке', 'Упражнение для бицепса.', 'Прикрепите рукоять к нижнему блоку. Держите локти около корпуса, сгибайте руки и контролируйте возвращение.', 'beginner', 'weight_reps', ARRAY['Бицепс']::TEXT[], ARRAY['cable-crossover']::TEXT[]), -- 0868-G08RZcQ.gif
    ('cable-rope-pushdown', 'Разгибание рук на верхнем блоке с канатом', 'Упражнение для трицепса.', 'Возьмите канат верхнего блока. Прижмите локти к корпусу, разогните руки вниз и плавно согните обратно.', 'beginner', 'weight_reps', ARRAY['Трицепс']::TEXT[], ARRAY['cable-crossover']::TEXT[]), -- 0200-dU605di.gif
    ('cable-overhead-triceps-extension', 'Разгибание рук из-за головы в кроссовере', 'Упражнение для трицепса.', 'Встаньте спиной к блоку с канатной рукоятью. Направьте локти вперёд и разогните руки, сохраняя устойчивый корпус.', 'intermediate', 'weight_reps', ARRAY['Трицепс']::TEXT[], ARRAY['cable-crossover']::TEXT[]), -- 0194-2IxROQ1.gif
    ('dumbbell-overhead-triceps-extension', 'Разгибание рук с гантелью из-за головы', 'Упражнение для трицепса.', 'Поднимите гантель над головой. Согните локти, опуская гантель за голову, и плавно разогните руки.', 'intermediate', 'weight_reps', ARRAY['Трицепс']::TEXT[], ARRAY['dumbbell']::TEXT[]), -- 0430-PdmaD0N.gif
    ('assisted-triceps-dip', 'Отжимания на брусьях в гравитроне', 'Упражнение для трицепса.', 'Настройте помощь противовеса, разместитесь на подвижной опоре. Согните локти и плавно выпрямите руки.', 'intermediate', 'reps', ARRAY['Трицепс', 'Грудные мышцы', 'Плечи']::TEXT[], ARRAY['assisted-dip-chin']::TEXT[]), -- 0019-J60bN17.gif
    ('pull-up', 'Подтягивания на турнике', 'Упражнение для мышц спины.', 'Возьмитесь за перекладину прямым хватом. Подтянитесь, направляя локти вниз, и контролируемо опуститесь.', 'intermediate', 'reps', ARRAY['Мышцы спины', 'Бицепс']::TEXT[], ARRAY['pull-up-bar']::TEXT[]), -- 0652-lBDjFxJ.gif
    ('barbell-bent-over-row', 'Тяга штанги в наклоне', 'Упражнение для мышц спины.', 'Наклоните корпус с ровной спиной и слегка согнутыми коленями. Подтяните гриф к корпусу и плавно опустите.', 'intermediate', 'weight_reps', ARRAY['Мышцы спины', 'Бицепс']::TEXT[], ARRAY['barbell']::TEXT[]), -- 0027-eZyBC3j.gif
    ('cable-straight-arm-pulldown', 'Тяга верхнего блока прямыми руками', 'Упражнение для мышц спины.', 'Встаньте перед верхним блоком. С почти прямыми руками опустите рукоять к бёдрам и плавно верните её вверх.', 'intermediate', 'weight_reps', ARRAY['Мышцы спины']::TEXT[], ARRAY['cable-crossover']::TEXT[]), -- 0238-x69MAlq.gif
    ('barbell-full-squat', 'Приседания со штангой', 'Упражнение для мышц ног.', 'Установите гриф на верх спины, поставьте стопы устойчиво. Опуститесь на комфортную глубину и выпрямьтесь, сохраняя контроль.', 'intermediate', 'weight_reps', ARRAY['Мышцы ног', 'Ягодичные мышцы']::TEXT[], ARRAY['barbell', 'squat-rack']::TEXT[]), -- 0043-qXTaZnJ.gif
    ('walking-lunge', 'Выпады в ходьбе', 'Упражнение для мышц ног.', 'Сделайте шаг вперёд, мягко согните оба колена. Выпрямьтесь и перейдите к следующему шагу другой ногой.', 'beginner', 'reps', ARRAY['Мышцы ног', 'Ягодичные мышцы']::TEXT[], ARRAY[]::TEXT[]), -- 1460-IZVHb27.gif
    ('dumbbell-step-up', 'Зашагивания на возвышение с гантелями', 'Упражнение для мышц ног.', 'Поставьте стопу на устойчивую платформу. Поднимитесь, опираясь на эту ногу, и плавно спуститесь. Чередуйте стороны.', 'intermediate', 'weight_reps', ARRAY['Мышцы ног', 'Ягодичные мышцы']::TEXT[], ARRAY['dumbbell', 'step-platform']::TEXT[]), -- 0431-aXtJhlg.gif
    ('dumbbell-standing-calf-raise', 'Подъёмы на носки с гантелями', 'Упражнение для мышц ног.', 'Встаньте носками на устойчивую низкую платформу с гантелями. Поднимите пятки и медленно опустите, сохраняя равновесие.', 'beginner', 'weight_reps', ARRAY['Мышцы ног']::TEXT[], ARRAY['dumbbell', 'step-platform']::TEXT[]), -- 0417-dPmaUaU.gif
    ('barbell-glute-bridge', 'Ягодичный мостик со штангой', 'Упражнение для ягодичных мышц.', 'Лягте на пол, согните ноги. Расположите гриф с мягкой накладкой на тазу. Поднимите таз, затем плавно опустите.', 'intermediate', 'weight_reps', ARRAY['Ягодичные мышцы', 'Мышцы ног']::TEXT[], ARRAY['barbell']::TEXT[]), -- 1409-qKBpF7I.gif
    ('barbell-romanian-deadlift', 'Румынская тяга со штангой', 'Упражнение для ягодичных мышц.', 'Держите гриф перед бёдрами. Слегка согните колени, отведите таз назад и опустите гриф вдоль ног, затем выпрямьтесь.', 'intermediate', 'weight_reps', ARRAY['Ягодичные мышцы', 'Мышцы ног', 'Мышцы спины']::TEXT[], ARRAY['barbell']::TEXT[]), -- 0085-wQ2c4XD.gif
    ('dumbbell-rear-lunge', 'Обратные выпады с гантелями', 'Упражнение для ягодичных мышц.', 'Сделайте шаг назад с гантелями в руках. Согните ноги, затем вернитесь в стойку. Чередуйте стороны.', 'intermediate', 'weight_reps', ARRAY['Ягодичные мышцы', 'Мышцы ног']::TEXT[], ARRAY['dumbbell']::TEXT[]), -- 0381-SSsBDwB.gif
    ('cable-standing-hip-extension', 'Отведение ноги назад в кроссовере', 'Упражнение для ягодичных мышц.', 'Закрепите манжету на голени, держитесь за стойку. Отведите ногу назад, сохраняя корпус устойчивым, и плавно вернитесь.', 'intermediate', 'weight_reps', ARRAY['Ягодичные мышцы', 'Мышцы ног']::TEXT[], ARRAY['cable-crossover']::TEXT[]), -- 0228-Kpajagk.gif
    ('kettlebell-swing', 'Махи гирей', 'Упражнение для ягодичных мышц.', 'Удерживая гирю двумя руками, отведите таз назад и выполните мах за счёт разгибания бёдер. Контролируйте возврат.', 'intermediate', 'weight_reps', ARRAY['Ягодичные мышцы', 'Мышцы ног', 'Мышцы спины']::TEXT[], ARRAY['kettlebell']::TEXT[]), -- 0549-UHJlbu3.gif
    ('crunch-floor', 'Скручивания на полу', 'Упражнение для мышц кора.', 'Лягте на спину, согните колени. Поднимите плечи, напрягая мышцы живота, и медленно опуститесь.', 'beginner', 'reps', ARRAY['Мышцы кора']::TEXT[], ARRAY[]::TEXT[]), -- 0274-TFqbd8t.gif
    ('reverse-crunch', 'Обратные скручивания', 'Упражнение для мышц кора.', 'Лягте на спину, согните ноги и поднимите колени. Плавно подтяните таз к груди и вернитесь в исходное положение.', 'beginner', 'reps', ARRAY['Мышцы кора']::TEXT[], ARRAY[]::TEXT[]), -- 0872-nCU1Ekp.gif
    ('russian-twist', 'Русские скручивания', 'Упражнение для мышц кора.', 'Сядьте, слегка отклоните корпус. Поворачивайте грудную клетку вправо и влево с контрольным движением.', 'intermediate', 'reps', ARRAY['Мышцы кора']::TEXT[], ARRAY[]::TEXT[]), -- 0687-XVDdcoj.gif
    ('dead-bug', 'Мёртвый жук', 'Упражнение для мышц кора.', 'Лягте на спину, поднимите руки и согнутые ноги. Поочерёдно выпрямляйте противоположные руку и ногу, удерживая поясницу.', 'beginner', 'reps', ARRAY['Мышцы кора']::TEXT[], ARRAY[]::TEXT[]), -- 0276-iny3m5y.gif
    ('jump-rope', 'Прыжки на скакалке', 'Кардиоупражнение для выносливости.', 'Вращайте скакалку кистями. Выполняйте небольшие мягкие прыжки, поддерживая ровный темп.', 'beginner', 'duration', ARRAY['Мышцы ног']::TEXT[], ARRAY['jump-rope']::TEXT[]), -- 2612-e1e76I2.gif
    ('burpee', 'Бёрпи', 'Кардиоупражнение для выносливости.', 'Опуститесь в присед, перенесите руки на пол и выйдите в планку. Верните ноги к рукам, встаньте и подпрыгните.', 'intermediate', 'reps', ARRAY['Мышцы ног', 'Грудные мышцы', 'Плечи', 'Мышцы кора']::TEXT[], ARRAY[]::TEXT[]), -- 1160-dK9394r.gif
    ('mountain-climber', 'Альпинист', 'Кардиоупражнение для выносливости.', 'Из планки на прямых руках поочерёдно подтягивайте колени к груди. Удерживайте устойчивый корпус.', 'beginner', 'duration', ARRAY['Мышцы кора', 'Мышцы ног']::TEXT[], ARRAY[]::TEXT[]), -- 0630-RJgzwny.gif
    ('jumping-jack', 'Прыжки Jumping Jack', 'Кардиоупражнение для выносливости.', 'Прыгните, расставляя ноги и поднимая руки через стороны. Следующим прыжком вернитесь в исходное положение.', 'beginner', 'duration', ARRAY['Мышцы ног', 'Плечи']::TEXT[], ARRAY[]::TEXT[]), -- 3224-1g5bPpA.gif
    ('assisted-chest-dip', 'Отжимания на грудь в гравитроне', 'Упражнение для грудных мышц.', 'Настройте противовес, возьмитесь за рукояти. Слегка наклоните корпус, согните локти и контролируемо выжмитесь вверх.', 'intermediate', 'reps', ARRAY['Грудные мышцы', 'Трицепс', 'Плечи']::TEXT[], ARRAY['assisted-dip-chin']::TEXT[]), -- 0009-PAgTVaK.gif
    ('lever-shoulder-press', 'Жим на плечи в тренажёре', 'Упражнение для мышц плеч.', 'Настройте сиденье и обопритесь на спинку. Выжмите рукояти вверх и плавно опустите до исходного положения.', 'beginner', 'weight_reps', ARRAY['Плечи', 'Трицепс']::TEXT[], ARRAY['shoulder-press-machine']::TEXT[]), -- 0869-vqsbmL0.gif
    ('lever-preacher-curl', 'Сгибание рук в тренажёре Скотта', 'Упражнение для бицепса.', 'Настройте сиденье, разместите плечи на наклонной опоре. Согните локти и плавно вернитесь в исходное положение.', 'beginner', 'weight_reps', ARRAY['Бицепс']::TEXT[], ARRAY['preacher-curl-machine']::TEXT[]), -- 0592-b6hQYMb.gif
    ('barbell-skull-crusher', 'Французский жим штанги лёжа', 'Упражнение для трицепса.', 'Лягте на скамью и поднимите гриф над корпусом. Сгибайте локти, контролируя опускание грифа, затем плавно разогните руки.', 'intermediate', 'weight_reps', ARRAY['Трицепс']::TEXT[], ARRAY['barbell', 'bench-press-bench']::TEXT[]), -- 0060-h8LFzo9.gif
    ('chin-up', 'Подтягивания обратным хватом', 'Упражнение для мышц спины.', 'Возьмитесь за перекладину обратным хватом. Подтянитесь с контролем корпуса и плавно опуститесь.', 'intermediate', 'reps', ARRAY['Мышцы спины', 'Бицепс']::TEXT[], ARRAY['pull-up-bar']::TEXT[]), -- 1326-T2mxWqc.gif
    ('hyperextension', 'Гиперэкстензия', 'Упражнение для мышц спины.', 'Расположите таз на опоре, зафиксируйте стопы. Плавно наклонитесь в тазобедренных суставах и вернитесь до прямой линии корпуса.', 'beginner', 'reps', ARRAY['Мышцы спины', 'Ягодичные мышцы', 'Мышцы ног']::TEXT[], ARRAY['hyperextension-bench']::TEXT[]), -- 0489-zhMwOwE.gif
    ('lever-seated-calf-raise', 'Подъёмы на носки в тренажёре сидя', 'Упражнение для мышц ног.', 'Поставьте носки на платформу и разместите валики на бёдрах. Поднимите пятки, затем медленно опустите.', 'beginner', 'weight_reps', ARRAY['Мышцы ног']::TEXT[], ARRAY['seated-calf-raise-machine']::TEXT[]), -- 0594-bOOdeyc.gif
    ('lever-lying-leg-curl', 'Сгибание ног в тренажёре лёжа', 'Упражнение для мышц ног.', 'Лягте на опору, настройте валик за голенями. Согните колени и плавно разогните ноги.', 'beginner', 'weight_reps', ARRAY['Мышцы ног']::TEXT[], ARRAY['leg-curl']::TEXT[]), -- 0586-17lJ1kr.gif
    ('lever-seated-hip-adduction', 'Сведение ног в тренажёре', 'Упражнение для мышц ног.', 'Сядьте и установите подушки с внутренней стороны бёдер. Плавно сведите колени и вернитесь в исходное положение.', 'beginner', 'weight_reps', ARRAY['Мышцы ног']::TEXT[], ARRAY['hip-adduction']::TEXT[]), -- 0598-oHsrypV.gif
    ('dumbbell-romanian-deadlift', 'Румынская тяга с гантелями', 'Упражнение для ягодичных мышц.', 'Держите гантели перед бёдрами. Отведите таз назад, опустите гантели вдоль ног и выпрямите корпус.', 'intermediate', 'weight_reps', ARRAY['Ягодичные мышцы', 'Мышцы ног', 'Мышцы спины']::TEXT[], ARRAY['dumbbell']::TEXT[]), -- 1459-rR0LJzx.gif
    ('hanging-leg-raise', 'Подъём ног в висе', 'Упражнение для мышц кора.', 'Повисните на перекладине. Поднимите ноги с контролем корпуса и медленно опустите, избегая раскачивания.', 'intermediate', 'reps', ARRAY['Мышцы кора']::TEXT[], ARRAY['pull-up-bar']::TEXT[]), -- 0472-I3tsCnC.gif
    ('cable-kneeling-crunch', 'Скручивания на верхнем блоке', 'Упражнение для мышц кора.', 'Встаньте на колени перед блоком, удерживая канат у головы. Согните корпус, затем плавно вернитесь в исходное положение.', 'intermediate', 'weight_reps', ARRAY['Мышцы кора']::TEXT[], ARRAY['cable-crossover']::TEXT[]), -- 0175-WW95auq.gif
    ('elliptical-cardio', 'Ходьба на эллиптическом тренажёре', 'Кардиоупражнение для выносливости.', 'Встаньте на педали, начните плавное движение с лёгким сопротивлением. Поддерживайте комфортный темп.', 'beginner', 'distance_duration', ARRAY['Мышцы ног', 'Ягодичные мышцы']::TEXT[], ARRAY['elliptical-machine']::TEXT[]), -- 2141-rjtuP6X.gif
    ('stepmill-cardio', 'Ходьба на лестничном тренажёре', 'Кардиоупражнение для выносливости.', 'Начните подниматься по движущимся ступеням в комфортном темпе, сохраняйте устойчивую осанку.', 'beginner', 'duration', ARRAY['Мышцы ног', 'Ягодичные мышцы']::TEXT[], ARRAY['stepmill-machine']::TEXT[]), -- 2311-j9Q5crt.gif
    ('hamstring-stretch', 'Растяжка задней поверхности бедра', 'Растяжка и подвижность.', 'Примите устойчивое положение с выпрямленной ногой. Мягко наклонитесь до ощущения натяжения и удерживайте без рывков.', 'beginner', 'duration', ARRAY['Мышцы ног']::TEXT[], ARRAY[]::TEXT[]), -- 1511-99rWm7w.gif
    ('rear-deltoid-stretch', 'Растяжка задней дельты', 'Растяжка и подвижность.', 'Приведите прямую руку поперёк груди, поддерживая её второй рукой. Удерживайте мягкое натяжение и смените сторону.', 'beginner', 'duration', ARRAY['Плечи']::TEXT[], ARRAY[]::TEXT[]), -- 0669-xifhB5W.gif
    ('kneeling-lat-stretch', 'Растяжка широчайших мышц', 'Растяжка и подвижность.', 'Встаньте на колени и вытяните руки вперёд, мягко опуская корпус. Удерживайте комфортное положение и спокойно дышите.', 'beginner', 'duration', ARRAY['Мышцы спины']::TEXT[], ARRAY[]::TEXT[]), -- 1346-f38OEuO.gif
    ('seated-glute-stretch', 'Растяжка ягодичных мышц сидя', 'Растяжка и подвижность.', 'Сядьте, расположите одну согнутую ногу поверх другой. Мягко наклонитесь к ногам и удерживайте положение, затем смените сторону.', 'beginner', 'duration', ARRAY['Ягодичные мышцы']::TEXT[], ARRAY[]::TEXT[]), -- 1424-DeDThfG.gif
    ('calf-wall-stretch', 'Растяжка икроножных мышц у стены', 'Растяжка и подвижность.', 'Обопритесь ладонями о стену, одну ногу поставьте назад. Удерживайте пятку на полу и мягко перенесите вес вперёд.', 'beginner', 'duration', ARRAY['Мышцы ног']::TEXT[], ARRAY[]::TEXT[]), -- 1377-m0tCHqc.gif
    ('world-greatest-stretch', 'Комплексная растяжка всего тела', 'Растяжка и подвижность.', 'Выполните длинный выпад с опорой рукой на пол. Плавно поверните грудную клетку в сторону передней ноги. Повторите на другой стороне.', 'intermediate', 'duration', ARRAY['Мышцы ног', 'Ягодичные мышцы', 'Мышцы кора', 'Мышцы спины']::TEXT[], ARRAY[]::TEXT[]); -- 1604-DFGXwZr.gif

INSERT INTO "exercises" ("catalog_key", "name", "description", "instructions", "difficulty", "measurement_type", "updated_at")
SELECT catalog_key, name, description, instructions, difficulty, measurement_type, CURRENT_TIMESTAMP
FROM expanded_exercise_catalog
ON CONFLICT ("name") DO UPDATE SET "catalog_key" = EXCLUDED."catalog_key"
WHERE "exercises"."catalog_key" IS NULL;

DO $$
BEGIN
    IF (SELECT count(*) FROM expanded_exercise_catalog seed JOIN exercises e USING (catalog_key)) <> 60 THEN
        RAISE EXCEPTION 'Expected 60 exercises in the expanded catalog';
    END IF;
    IF EXISTS (
        SELECT 1 FROM expanded_exercise_catalog seed CROSS JOIN LATERAL unnest(seed.equipment_keys) required(key)
        WHERE NOT EXISTS (SELECT 1 FROM equipment eq WHERE eq.key = required.key)
    ) OR EXISTS (
        SELECT 1 FROM expanded_exercise_catalog seed CROSS JOIN LATERAL unnest(seed.muscles) required(name)
        WHERE NOT EXISTS (SELECT 1 FROM muscle_groups m WHERE m.name = required.name)
    ) THEN
        RAISE EXCEPTION 'Expanded catalog has an unknown muscle group or equipment key';
    END IF;
END $$;

INSERT INTO "exercise_muscle_groups" ("exercise_id", "muscle_group_id")
SELECT e.id, m.id FROM expanded_exercise_catalog seed
JOIN exercises e ON e.catalog_key = seed.catalog_key
JOIN muscle_groups m ON m.name = ANY(seed.muscles)
ON CONFLICT DO NOTHING;

INSERT INTO "exercise_equipment" ("exercise_id", "equipment_key")
SELECT e.id, eq.key FROM expanded_exercise_catalog seed
JOIN exercises e ON e.catalog_key = seed.catalog_key
JOIN equipment eq ON eq.key = ANY(seed.equipment_keys)
ON CONFLICT DO NOTHING;

INSERT INTO "exercise_media" ("exercise_id", "media_type", "url", "caption", "sort_order")
SELECT e.id, 'image', '/exercise-demos/exercisedb/' || seed.catalog_key || '.gif', 'ExerciseDB · AscendAPI', -1
FROM expanded_exercise_catalog seed
JOIN exercises e ON e.catalog_key = seed.catalog_key
ON CONFLICT ("exercise_id", "sort_order") DO NOTHING;

COMMIT;
