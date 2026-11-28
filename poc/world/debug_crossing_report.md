# WimmelWorld – Kreuzungs-Diagnose Chunk 504,499

Erzeugt von `poc/world/debug_crossing.js` (Diagnose, keine Produktionsaenderung).

- Seed: 7, Aufloesung: 1024, Radius: 2
- Chunk: 504,499 (3x3 Fenster, 207² Samples)
- Terrain-Hash: `93d449fd`, Klima-Hash: `2949a967`

==============================================================================
CONFIG A: App-Default 'ruhig' (legacy Gate, riverWidthScale=1)
==============================================================================
  chunk build: 637 ms, hash 44f98af0, derive eb32ae22
  window: 207², source 256², start 25, sampleSpacing actual 1.00000 m (declared 1.0 m), window actual 207.00 m
  gate path: source=legacy, chunk=NONE (legacy)
  chunk metrics: crossings=0, sharedNode=0, corridor=0, gateIterations=0, adjusted=0, widthAdjusted=0, disabled=0, minCorridor=5.09 m
  source metrics: crossings=0, sharedNode=0, corridor=0, adjusted=2, widthAdjusted=0, disabled=0
  terrain metric riverCrossings=0

  Gezeichnete / rasterisierte Fluesse im Fenster (IDs, Node-Pfad, Breite, Hoehe, Fenster-Koordinaten):
   #0 edge 60935->60793 | order 1 | vol 1.12 | width 1.00 m | display 0 | perennial 0 | waterActive no | vectorDrawn no
       A window=(17.61,235.73) world=(503.276,501.422) h=743.63 m
       B window=(-89.42,137.12) world=(501.732,499.999) h=735.27 m
       height range along polyline 736.25..743.63 m
       window points: (17.61,235.73) (12.81,227.52) (12.80,214.11) (9.63,204.12) (3.94,196.88) (-3.74,191.79) (-13.27,188.71) (-24.21,187.15) (-35.91,186.43) (-47.60,185.70) (-58.54,184.14) (-68.06,181.06) (-75.75,175.97) (-81.44,168.73) (-84.61,158.74) (-84.62,145.33) (-89.42,137.12)
       meander factor final/raw: mean 1.000 min 1.000 max 1.000 (raw 16-segment polyline, 14 interior points)
   #1 edge 61159->61792 | order 3 | vol 10.47 | width 3.00 m | display 0 | perennial 1 | waterActive yes | vectorDrawn no
       A window=(59.08,92.84) world=(503.874,499.361) h=730.42 m
       B window=(-11.22,-45.20) world=(502.860,497.370) h=717.66 m
       height range along polyline 717.66..730.42 m
       window points: (59.08,92.84) (56.29,83.39) (62.50,69.37) (70.05,54.66) (70.15,43.74) (63.57,36.23) (52.97,30.76) (39.29,26.87) (23.93,23.82) (8.58,20.78) (-5.11,16.88) (-15.71,11.42) (-22.28,3.90) (-24.50,-5.84) (-21.18,-18.39) (-10.95,-34.47) (-11.22,-45.20)
       meander factor final/raw: mean 1.000 min 1.000 max 1.000 (raw 16-segment polyline, 14 interior points)
   #2 edge 61569->61159 | order 3 | vol 11.37 | width 3.00 m | display 0 | perennial 1 | waterActive yes | vectorDrawn no
       A window=(164.75,264.46) world=(505.398,501.836) h=744.18 m
       B window=(59.08,92.84) world=(503.874,499.361) h=730.42 m
       height range along polyline 731.76..745.79 m
       window points: (164.75,264.46) (157.63,254.05) (147.69,245.38) (137.37,236.94) (129.37,227.07) (123.45,215.92) (118.79,204.00) (115.09,191.49) (111.92,178.65) (108.74,165.81) (105.04,153.30) (100.38,141.37) (94.46,130.23) (86.45,120.37) (76.11,111.94) (66.19,103.26) (59.08,92.84)
       meander factor final/raw: mean 0.250 min 0.250 max 0.250 (raw 16-segment polyline, 14 interior points)
   #3 edge 61740->61159 | order 1 | vol 6.31 | width 1.00 m | display 0 | perennial 1 | waterActive yes | vectorDrawn no
       A window=(282.96,171.26) world=(507.103,500.492) h=734.79 m
       B window=(59.08,92.84) world=(503.874,499.361) h=730.42 m
       height range along polyline 729.93..734.79 m
       window points: (282.96,171.26) (269.44,165.03) (257.10,155.40) (243.98,148.00) (230.24,142.40) (216.00,138.20) (201.30,135.31) (186.26,133.41) (171.02,132.05) (155.79,130.69) (140.74,128.80) (126.05,125.90) (111.81,121.71) (98.32,115.37) (85.67,106.64) (72.89,98.28) (59.08,92.84)
       meander factor final/raw: mean 0.250 min 0.250 max 0.250 (raw 16-segment polyline, 14 interior points)
   #4 edge 61750->62052 | order 1 | vol 1.12 | width 1.00 m | display 0 | perennial 0 | waterActive no | vectorDrawn no
       A window=(211.16,-0.19) world=(506.067,498.019) h=708.52 m
       B window=(197.68,-193.22) world=(505.873,495.235) h=708.95 m
       height range along polyline 708.52..709.46 m
       window points: (211.16,-0.19) (214.00,-12.51) (226.24,-25.49) (232.30,-38.03) (233.40,-50.23) (230.61,-62.16) (224.22,-73.84) (215.07,-85.33) (204.42,-96.71) (193.78,-108.09) (184.62,-119.57) (178.23,-131.25) (175.44,-143.18) (176.54,-155.38) (182.60,-167.92) (194.84,-180.90) (197.68,-193.22)
       meander factor final/raw: mean 1.000 min 1.000 max 1.000 (raw 16-segment polyline, 14 interior points)

  Unabhaengige Paar-Pruefung (alle wasseraktiven Fluesse, exakte Polylinien + Breitenkorridor):

   PAAR #1 (edge 61159->61792, w=3.00 m, order 3, display 0, per 1)  x  #2 (edge 61569->61159, w=3.00 m, order 3, display 0, per 1)
     gemeinsamer Konfluenz-Knoten 61159 window=(59.08,92.84) world=(503.874,499.361) h=730.42 m
     Knoten-Touch (kein Crossing): Seg 0/15 bei (59.08,92.84)
     Korridor<2m: Seg 0/15 d=0.00 m, Bankabstand=-3.00 m, Knotenabstand=0.00 m [Terminalsegment]
     kleinster Bankabstand=-3.00 m
     Gate-Entscheidung: Nur Breitenkorridor-Kontakt, kein Centerline-Crossing.
       - source gate=legacy, chunk gate=none, nodeExclusion=6 m, clearance=2 m
       - deriveChunkAOI fuehrt keinen Crossing-Gate aus: chunkConflict=null => metrics.aoiRiverCrossings ist per Konstruktion 0.
       - Legacy-AOI-Gate nutzt visibleOnly=true: mindestens ein Fluss hat display=0 und wird vom Gate vollstaendig uebersprungen, obwohl er als Wasser rasterisiert wird.
       - Legacy-AOI-Gate ueberspringt JEDES Paar mit gemeinsamem Knoten (sharesNode in resolveAoiRivers). Die Maeander-Kurven vor der Konfluenz werden daher nie geprueft.

   PAAR #1 (edge 61159->61792, w=3.00 m, order 3, display 0, per 1)  x  #3 (edge 61740->61159, w=1.00 m, order 1, display 0, per 1)
     gemeinsamer Konfluenz-Knoten 61159 window=(59.08,92.84) world=(503.874,499.361) h=730.42 m
     Knoten-Touch (kein Crossing): Seg 0/15 bei (59.08,92.84)
     Korridor<2m: Seg 0/15 d=0.00 m, Bankabstand=-2.00 m, Knotenabstand=0.00 m [Terminalsegment]
     kleinster Bankabstand=-2.00 m
     Gate-Entscheidung: Nur Breitenkorridor-Kontakt, kein Centerline-Crossing.
       - source gate=legacy, chunk gate=none, nodeExclusion=6 m, clearance=2 m
       - deriveChunkAOI fuehrt keinen Crossing-Gate aus: chunkConflict=null => metrics.aoiRiverCrossings ist per Konstruktion 0.
       - Legacy-AOI-Gate nutzt visibleOnly=true: mindestens ein Fluss hat display=0 und wird vom Gate vollstaendig uebersprungen, obwohl er als Wasser rasterisiert wird.
       - Legacy-AOI-Gate ueberspringt JEDES Paar mit gemeinsamem Knoten (sharesNode in resolveAoiRivers). Die Maeander-Kurven vor der Konfluenz werden daher nie geprueft.

   PAAR #2 (edge 61569->61159, w=3.00 m, order 3, display 0, per 1)  x  #3 (edge 61740->61159, w=1.00 m, order 1, display 0, per 1)
     gemeinsamer Konfluenz-Knoten 61159 window=(59.08,92.84) world=(503.874,499.361) h=730.42 m
     Knoten-Touch (kein Crossing): Seg 15/15 bei (59.08,92.84)
     Korridor<2m: Seg 15/15 d=0.00 m, Bankabstand=-2.00 m, Knotenabstand=0.00 m [Terminalsegment]
     kleinster Bankabstand=-2.00 m
     Gate-Entscheidung: Nur Breitenkorridor-Kontakt, kein Centerline-Crossing.
       - source gate=legacy, chunk gate=none, nodeExclusion=6 m, clearance=2 m
       - deriveChunkAOI fuehrt keinen Crossing-Gate aus: chunkConflict=null => metrics.aoiRiverCrossings ist per Konstruktion 0.
       - Legacy-AOI-Gate nutzt visibleOnly=true: mindestens ein Fluss hat display=0 und wird vom Gate vollstaendig uebersprungen, obwohl er als Wasser rasterisiert wird.
       - Legacy-AOI-Gate ueberspringt JEDES Paar mit gemeinsamem Knoten (sharesNode in resolveAoiRivers). Die Maeander-Kurven vor der Konfluenz werden daher nie geprueft.

==============================================================================
CONFIG B: AOI-Preset 'neutral' (legacy Gate, riverWidthScale=0)
==============================================================================
  chunk build: 301 ms, hash c43d757f, derive affb19b8
  window: 207², source 256², start 25, sampleSpacing actual 1.00000 m (declared 1.0 m), window actual 207.00 m
  gate path: source=legacy, chunk=NONE (legacy)
  chunk metrics: crossings=0, sharedNode=0, corridor=0, gateIterations=2, adjusted=2, widthAdjusted=3, disabled=0, minCorridor=10.85 m
  source metrics: crossings=0, sharedNode=0, corridor=0, adjusted=0, widthAdjusted=4, disabled=0
  terrain metric riverCrossings=0

  Gezeichnete / rasterisierte Fluesse im Fenster (IDs, Node-Pfad, Breite, Hoehe, Fenster-Koordinaten):
   #0 edge 60935->60793 | order 1 | vol 1.12 | width 8.57 m | display 0 | perennial 0 | waterActive no | vectorDrawn no
       A window=(17.61,235.73) world=(503.276,501.422) h=740.18 m
       B window=(-89.42,137.12) world=(501.732,499.999) h=731.68 m
       height range along polyline 732.76..740.18 m
       window points: (17.61,235.73) (12.81,227.52) (12.80,214.11) (9.63,204.12) (3.94,196.88) (-3.74,191.79) (-13.27,188.71) (-24.21,187.15) (-35.91,186.43) (-47.60,185.70) (-58.54,184.14) (-68.06,181.06) (-75.75,175.97) (-81.44,168.73) (-84.61,158.74) (-84.62,145.33) (-89.42,137.12)
       meander factor final/raw: mean 1.000 min 1.000 max 1.000 (raw 16-segment polyline, 14 interior points)
   #1 edge 61159->61792 | order 3 | vol 10.47 | width 17.96 m | display 1 | perennial 1 | waterActive yes | vectorDrawn yes
       A window=(59.08,92.84) world=(503.874,499.361) h=721.93 m
       B window=(-11.22,-45.20) world=(502.860,497.370) h=712.80 m
       height range along polyline 710.70..721.93 m
       window points: (59.08,92.84) (56.29,83.39) (62.50,69.37) (70.05,54.66) (70.15,43.74) (63.57,36.23) (52.97,30.76) (39.29,26.87) (23.93,23.82) (8.58,20.78) (-5.11,16.88) (-15.71,11.42) (-22.28,3.90) (-24.50,-5.84) (-21.18,-18.39) (-10.95,-34.47) (-11.22,-45.20)
       meander factor final/raw: mean 1.000 min 1.000 max 1.000 (raw 16-segment polyline, 14 interior points)
   #2 edge 61569->61159 | order 3 | vol 11.37 | width 18.55 m | display 1 | perennial 1 | waterActive yes | vectorDrawn yes
       A window=(164.75,264.46) world=(505.398,501.836) h=745.79 m
       B window=(59.08,92.84) world=(503.874,499.361) h=721.93 m
       height range along polyline 723.52..748.74 m
       window points: (164.75,264.46) (157.63,254.05) (147.69,245.38) (137.37,236.94) (129.37,227.07) (123.45,215.92) (118.79,204.00) (115.09,191.49) (111.92,178.65) (108.74,165.81) (105.04,153.30) (100.38,141.37) (94.46,130.23) (86.45,120.37) (76.11,111.94) (66.19,103.26) (59.08,92.84)
       meander factor final/raw: mean 0.250 min 0.250 max 0.250 (raw 16-segment polyline, 14 interior points)
   #3 edge 61740->61159 | order 1 | vol 6.31 | width 14.84 m | display 0 | perennial 1 | waterActive yes | vectorDrawn no
       A window=(282.96,171.26) world=(507.103,500.492) h=730.15 m
       B window=(59.08,92.84) world=(503.874,499.361) h=721.93 m
       height range along polyline 721.65..731.33 m
       window points: (282.96,171.26) (269.44,165.03) (257.10,155.40) (243.98,148.00) (230.24,142.40) (216.00,138.20) (201.30,135.31) (186.26,133.41) (171.02,132.05) (155.79,130.69) (140.74,128.80) (126.05,125.90) (111.81,121.71) (98.32,115.37) (85.67,106.64) (72.89,98.28) (59.08,92.84)
       meander factor final/raw: mean 0.250 min 0.250 max 0.250 (raw 16-segment polyline, 14 interior points)
   #4 edge 61750->62052 | order 1 | vol 1.12 | width 8.57 m | display 0 | perennial 0 | waterActive no | vectorDrawn no
       A window=(211.16,-0.19) world=(506.067,498.019) h=704.14 m
       B window=(197.68,-193.22) world=(505.873,495.235) h=703.82 m
       height range along polyline 703.42..704.14 m
       window points: (211.16,-0.19) (214.00,-12.51) (226.24,-25.49) (232.30,-38.03) (233.40,-50.23) (230.61,-62.16) (224.22,-73.84) (215.07,-85.33) (204.42,-96.71) (193.78,-108.09) (184.62,-119.57) (178.23,-131.25) (175.44,-143.18) (176.54,-155.38) (182.60,-167.92) (194.84,-180.90) (197.68,-193.22)
       meander factor final/raw: mean 1.000 min 1.000 max 1.000 (raw 16-segment polyline, 14 interior points)

  Unabhaengige Paar-Pruefung (alle wasseraktiven Fluesse, exakte Polylinien + Breitenkorridor):

   PAAR #1 (edge 61159->61792, w=17.96 m, order 3, display 1, per 1)  x  #2 (edge 61569->61159, w=18.55 m, order 3, display 1, per 1)
     gemeinsamer Konfluenz-Knoten 61159 window=(59.08,92.84) world=(503.874,499.361) h=721.93 m
     Knoten-Touch (kein Crossing): Seg 0/15 bei (59.08,92.84)
     Korridor<2m: Seg 0/14 d=12.61 m, Bankabstand=-5.64 m, Knotenabstand=0.00 m [Terminalsegment]
     Korridor<2m: Seg 0/15 d=0.00 m, Bankabstand=-18.25 m, Knotenabstand=0.00 m [Terminalsegment]
     Korridor<2m: Seg 1/15 d=9.85 m, Bankabstand=-8.41 m, Knotenabstand=9.85 m [Terminalsegment]
     kleinster Bankabstand=-18.25 m
     Gate-Entscheidung: Nur Breitenkorridor-Kontakt, kein Centerline-Crossing.
       - source gate=legacy, chunk gate=none, nodeExclusion=6 m, clearance=2 m
       - deriveChunkAOI fuehrt keinen Crossing-Gate aus: chunkConflict=null => metrics.aoiRiverCrossings ist per Konstruktion 0.
       - Legacy-AOI-Gate ueberspringt JEDES Paar mit gemeinsamem Knoten (sharesNode in resolveAoiRivers). Die Maeander-Kurven vor der Konfluenz werden daher nie geprueft.

   PAAR #1 (edge 61159->61792, w=17.96 m, order 3, display 1, per 1)  x  #3 (edge 61740->61159, w=14.84 m, order 1, display 0, per 1)
     gemeinsamer Konfluenz-Knoten 61159 window=(59.08,92.84) world=(503.874,499.361) h=721.93 m
     Knoten-Touch (kein Crossing): Seg 0/15 bei (59.08,92.84)
     Korridor<2m: Seg 0/14 d=14.84 m, Bankabstand=-1.56 m, Knotenabstand=0.00 m [Terminalsegment]
     Korridor<2m: Seg 0/15 d=0.00 m, Bankabstand=-16.40 m, Knotenabstand=0.00 m [Terminalsegment]
     Korridor<2m: Seg 1/15 d=9.85 m, Bankabstand=-6.55 m, Knotenabstand=9.85 m [Terminalsegment]
     kleinster Bankabstand=-16.40 m
     Gate-Entscheidung: Nur Breitenkorridor-Kontakt, kein Centerline-Crossing.
       - source gate=legacy, chunk gate=none, nodeExclusion=6 m, clearance=2 m
       - deriveChunkAOI fuehrt keinen Crossing-Gate aus: chunkConflict=null => metrics.aoiRiverCrossings ist per Konstruktion 0.
       - Legacy-AOI-Gate ueberspringt JEDES Paar mit gemeinsamem Knoten (sharesNode in resolveAoiRivers). Die Maeander-Kurven vor der Konfluenz werden daher nie geprueft.

   PAAR #2 (edge 61569->61159, w=18.55 m, order 3, display 1, per 1)  x  #3 (edge 61740->61159, w=14.84 m, order 1, display 0, per 1)
     gemeinsamer Konfluenz-Knoten 61159 window=(59.08,92.84) world=(503.874,499.361) h=721.93 m
     Knoten-Touch (kein Crossing): Seg 15/15 bei (59.08,92.84)
     Korridor<2m: Seg 11/12 d=15.09 m, Bankabstand=-1.61 m, Knotenabstand=51.47 m
     Korridor<2m: Seg 11/13 d=15.35 m, Bankabstand=-1.35 m, Knotenabstand=51.47 m
     Korridor<2m: Seg 12/12 d=12.36 m, Bankabstand=-4.33 m, Knotenabstand=42.40 m
     Korridor<2m: Seg 12/13 d=10.85 m, Bankabstand=-5.84 m, Knotenabstand=38.82 m
     Korridor<2m: Seg 12/14 d=13.75 m, Bankabstand=-2.95 m, Knotenabstand=38.82 m
     Korridor<2m: Seg 13/12 d=12.88 m, Bankabstand=-3.82 m, Knotenabstand=38.82 m
     Korridor<2m: Seg 13/13 d=10.14 m, Bankabstand=-6.55 m, Knotenabstand=29.61 m
     Korridor<2m: Seg 13/14 d=9.67 m, Bankabstand=-7.03 m, Knotenabstand=25.59 m
     ... 6 weitere Korridorpunkte
     kleinster Bankabstand=-16.69 m
     Gate-Entscheidung: Nur Breitenkorridor-Kontakt, kein Centerline-Crossing.
       - source gate=legacy, chunk gate=none, nodeExclusion=6 m, clearance=2 m
       - deriveChunkAOI fuehrt keinen Crossing-Gate aus: chunkConflict=null => metrics.aoiRiverCrossings ist per Konstruktion 0.
       - Legacy-AOI-Gate ueberspringt JEDES Paar mit gemeinsamem Knoten (sharesNode in resolveAoiRivers). Die Maeander-Kurven vor der Konfluenz werden daher nie geprueft.

==============================================================================
CONFIG C: AOI-Preset 'saoi9' (Liang-Barsky Gate, riverWidthScale=1)
==============================================================================
  chunk build: 378 ms, hash 0334cbab, derive e75d359e
  window: 207², source 256², start 25, sampleSpacing actual 1.00000 m (declared 1.0 m), window actual 207.00 m
  gate path: source=Liang-Barsky, chunk=Liang-Barsky
  chunk metrics: crossings=0, sharedNode=0, corridor=0, gateIterations=0, adjusted=0, widthAdjusted=0, disabled=0, minCorridor=5.09 m
  source metrics: crossings=0, sharedNode=0, corridor=0, adjusted=2, widthAdjusted=0, disabled=0
  terrain metric riverCrossings=0

  Gezeichnete / rasterisierte Fluesse im Fenster (IDs, Node-Pfad, Breite, Hoehe, Fenster-Koordinaten):
   #0 edge 60935->60793 | order 1 | vol 1.12 | width 1.00 m | display 0 | perennial 0 | waterActive no | vectorDrawn no
       A window=(17.61,235.73) world=(503.276,501.422) h=738.60 m
       B window=(-89.42,137.12) world=(501.732,499.999) h=731.93 m
       height range along polyline 733.01..743.54 m
       window points: (17.61,235.73) (12.81,227.52) (12.80,214.11) (9.63,204.12) (3.94,196.88) (-3.74,191.79) (-13.27,188.71) (-24.21,187.15) (-35.91,186.43) (-47.60,185.70) (-58.54,184.14) (-68.06,181.06) (-75.75,175.97) (-81.44,168.73) (-84.61,158.74) (-84.62,145.33) (-89.42,137.12)
       meander factor final/raw: mean 1.000 min 1.000 max 1.000 (raw 16-segment polyline, 14 interior points)
   #1 edge 61159->61792 | order 3 | vol 10.47 | width 3.00 m | display 0 | perennial 1 | waterActive yes | vectorDrawn no
       A window=(59.08,92.84) world=(503.874,499.361) h=730.43 m
       B window=(-11.22,-45.20) world=(502.860,497.370) h=713.13 m
       height range along polyline 713.13..730.43 m
       window points: (59.08,92.84) (56.29,83.39) (62.50,69.37) (70.05,54.66) (70.15,43.74) (63.57,36.23) (52.97,30.76) (39.29,26.87) (23.93,23.82) (8.58,20.78) (-5.11,16.88) (-15.71,11.42) (-22.28,3.90) (-24.50,-5.84) (-21.18,-18.39) (-10.95,-34.47) (-11.22,-45.20)
       meander factor final/raw: mean 1.000 min 1.000 max 1.000 (raw 16-segment polyline, 14 interior points)
   #2 edge 61569->61159 | order 3 | vol 11.37 | width 3.00 m | display 0 | perennial 1 | waterActive yes | vectorDrawn no
       A window=(164.75,264.46) world=(505.398,501.836) h=746.20 m
       B window=(59.08,92.84) world=(503.874,499.361) h=730.43 m
       height range along polyline 731.76..749.15 m
       window points: (164.75,264.46) (157.63,254.05) (147.69,245.38) (137.37,236.94) (129.37,227.07) (123.45,215.92) (118.79,204.00) (115.09,191.49) (111.92,178.65) (108.74,165.81) (105.04,153.30) (100.38,141.37) (94.46,130.23) (86.45,120.37) (76.11,111.94) (66.19,103.26) (59.08,92.84)
       meander factor final/raw: mean 0.250 min 0.250 max 0.250 (raw 16-segment polyline, 14 interior points)
   #3 edge 61740->61159 | order 1 | vol 6.31 | width 1.00 m | display 0 | perennial 1 | waterActive yes | vectorDrawn no
       A window=(282.96,171.26) world=(507.103,500.492) h=730.66 m
       B window=(59.08,92.84) world=(503.874,499.361) h=730.43 m
       height range along polyline 723.95..734.38 m
       window points: (282.96,171.26) (269.44,165.03) (257.10,155.40) (243.98,148.00) (230.24,142.40) (216.00,138.20) (201.30,135.31) (186.26,133.41) (171.02,132.05) (155.79,130.69) (140.74,128.80) (126.05,125.90) (111.81,121.71) (98.32,115.37) (85.67,106.64) (72.89,98.28) (59.08,92.84)
       meander factor final/raw: mean 0.250 min 0.250 max 0.250 (raw 16-segment polyline, 14 interior points)
   #4 edge 61750->62052 | order 1 | vol 1.12 | width 1.00 m | display 0 | perennial 0 | waterActive no | vectorDrawn no
       A window=(211.16,-0.19) world=(506.067,498.019) h=701.87 m
       B window=(197.68,-193.22) world=(505.873,495.235) h=702.32 m
       height range along polyline 701.87..703.92 m
       window points: (211.16,-0.19) (214.00,-12.51) (226.24,-25.49) (232.30,-38.03) (233.40,-50.23) (230.61,-62.16) (224.22,-73.84) (215.07,-85.33) (204.42,-96.71) (193.78,-108.09) (184.62,-119.57) (178.23,-131.25) (175.44,-143.18) (176.54,-155.38) (182.60,-167.92) (194.84,-180.90) (197.68,-193.22)
       meander factor final/raw: mean 1.000 min 1.000 max 1.000 (raw 16-segment polyline, 14 interior points)

  Unabhaengige Paar-Pruefung (alle wasseraktiven Fluesse, exakte Polylinien + Breitenkorridor):

   PAAR #1 (edge 61159->61792, w=3.00 m, order 3, display 0, per 1)  x  #2 (edge 61569->61159, w=3.00 m, order 3, display 0, per 1)
     gemeinsamer Konfluenz-Knoten 61159 window=(59.08,92.84) world=(503.874,499.361) h=730.43 m
     Knoten-Touch (kein Crossing): Seg 0/15 bei (59.08,92.84)
     Korridor<2m: Seg 0/15 d=0.00 m, Bankabstand=-3.00 m, Knotenabstand=0.00 m [Terminalsegment]
     kleinster Bankabstand=-3.00 m
     Gate-Entscheidung: Nur Breitenkorridor-Kontakt, kein Centerline-Crossing.
       - source gate=liang, chunk gate=liang, nodeExclusion=6 m, clearance=2 m
       - Liang-Gate: 1 Korridorkonflikte betreffen ein Terminalsegment; die Regel "else if (aNear || bNear) ignore" verwirft sie unabhaengig von der Entfernung zum Knoten.
       - Liang-Gate hat dieses Paar ohne verbleibenden Centerline-Hit geloest (Maeanderamplitude/Breite reduziert).

   PAAR #1 (edge 61159->61792, w=3.00 m, order 3, display 0, per 1)  x  #3 (edge 61740->61159, w=1.00 m, order 1, display 0, per 1)
     gemeinsamer Konfluenz-Knoten 61159 window=(59.08,92.84) world=(503.874,499.361) h=730.43 m
     Knoten-Touch (kein Crossing): Seg 0/15 bei (59.08,92.84)
     Korridor<2m: Seg 0/15 d=0.00 m, Bankabstand=-2.00 m, Knotenabstand=0.00 m [Terminalsegment]
     kleinster Bankabstand=-2.00 m
     Gate-Entscheidung: Nur Breitenkorridor-Kontakt, kein Centerline-Crossing.
       - source gate=liang, chunk gate=liang, nodeExclusion=6 m, clearance=2 m
       - Liang-Gate: 1 Korridorkonflikte betreffen ein Terminalsegment; die Regel "else if (aNear || bNear) ignore" verwirft sie unabhaengig von der Entfernung zum Knoten.
       - Liang-Gate hat dieses Paar ohne verbleibenden Centerline-Hit geloest (Maeanderamplitude/Breite reduziert).

   PAAR #2 (edge 61569->61159, w=3.00 m, order 3, display 0, per 1)  x  #3 (edge 61740->61159, w=1.00 m, order 1, display 0, per 1)
     gemeinsamer Konfluenz-Knoten 61159 window=(59.08,92.84) world=(503.874,499.361) h=730.43 m
     Knoten-Touch (kein Crossing): Seg 15/15 bei (59.08,92.84)
     Korridor<2m: Seg 15/15 d=0.00 m, Bankabstand=-2.00 m, Knotenabstand=0.00 m [Terminalsegment]
     kleinster Bankabstand=-2.00 m
     Gate-Entscheidung: Nur Breitenkorridor-Kontakt, kein Centerline-Crossing.
       - source gate=liang, chunk gate=liang, nodeExclusion=6 m, clearance=2 m
       - Liang-Gate: 1 Korridorkonflikte betreffen ein Terminalsegment; die Regel "else if (aNear || bNear) ignore" verwirft sie unabhaengig von der Entfernung zum Knoten.
       - Liang-Gate hat dieses Paar ohne verbleibenden Centerline-Hit geloest (Maeanderamplitude/Breite reduziert).

==============================================================================
FENSTER-/QUELLEN-PRUEFUNG (Gate vs. Rendering)
==============================================================================
  Rendering: paintChunk zeichnet aoi.rivers des deriveChunkAOI-Fensters,
  d.h. Quell-Indizes 25..231 aus dem 256² AOI-Quellfenster, umgerechnet mit x_window = x_source - 25.
  Quelle: buildChunkAOI erzeugt ein eigenes 256² Quell-AOI (= 256 m x 256 m bei 1 m/Sample), nicht das 1024-m-AOI der Hauptansicht. Das Quellgate sieht also 256 m, das Rendering nur den 207-m-Ausschnitt (25 Samples Rand auf jeder Seite).
  AOI-Quellgate: buildAOI laeuft auf dem 256² Quellfenster (Sample-Koordinaten 0..255).
  Chunk-Gate: laeuft nur bei riverCrossingGate=liang-barsky, ebenfalls auf dem 207²-Fenster und exakt denselben Koordinaten wie das Rendering.
  Legacy: KEIN Chunk-Gate; die 0 stammt aus chunkConflict=null.
  Halbsample/Verschiebung: Gate und Rendering nutzen im Chunk dieselben Sample-Koordinaten (kein zusaetzlicher Offset). Der Quell-Gate- versus Render-Unterschied ist der 25-Sample-Crop, keine Halbsample-Verschiebung.
  Massstab: chunkSampleSpacing=1.00000 m (exakt 1 m, da das Quell-AOI mit sampleSpacingM=1 aufgebaut wird). Breiten/Clearances in Metern und Sample-Distanzen sind hier also deckungsgleich; kein Massstabsfehler.
  Fensterbreite 207.00 m (207 Samples x 1 m).
  Randbedingung: paintChunk zeichnet zusaetzlich Vektorlinien mit lineWidth = 0.8 + 3.2*sqrt(volume/vmax), nicht mit river.width. Die Wasserflaeche selbst wird aber mit river.width/2 rasterisiert; das Gate prueft genau diese physikalische Breite.

==============================================================================
ROOT CAUSE
==============================================================================
  In den getesteten Konfigurationen wurde kein Centerline-Crossing der wasseraktiven Fluesse gefunden.

==============================================================================
KONKRETER FIX-VORSCHLAG (nur Beschreibung, nicht implementiert)
==============================================================================
  1) aoi.js / resolveAoiRivers: gemeinsame Knoten nicht mehr komplett ausschliessen. Statt sharesNode(i,j) die Liang-Regel verwenden: Hit nur ignorieren, wenn der Kreuzungspunkt <= riverCrossingNodeExclusionM vom gemeinsamen Knoten liegt. Fuer Korridorkonflikte den Abstand des Kontaktpunkts zum Knoten pruefen, nicht das ganze Terminalsegment (aNear/bNear) verwerfen.
  2) aoi.js / deriveChunkAOI: den Crossing-Gate auch fuer legacy ausfuehren oder chunkConflict aus dem Quell-Metric uebernehmen, damit metrics.aoiRiverCrossings die tatsaechlich gezeichnete Geometrie beschreibt und nicht konstant 0 ist.
  3) aoi.js: visibleOnly des Gates an die Rasterisierung koppeln. Der Renderer rastersiert active = perennial===1 || order>=2, nicht display!==0. Das Gate muss dieselbe Menge pruefen (oder der Renderer darf display=0 nicht als Wasser rastern).
  4) aoi.js / paintChunk oder Rasterisierung: Die Vektorlinie nutzt eine volumenabhaengige Pixelbreite, die Wasserflaeche dagegen river.width/2. Entweder die Vektorlinie an river.width koppeln oder ganz auf sie verzichten, damit Gate-Breite, Raster und sichtbare Linie dieselbe Geometrie beschreiben.
  5) Die 6-m-Knoten-Ausnahme kann fuer echte Konfluenz-Endpunkte bleiben, muss aber punktbezogen sein; sie darf keine 85-m-entfernten Maeanderkreuzungen verschlucken.

==============================================================================
OFFENE PUNKTE
==============================================================================
  - Welches AOI-Preset war im sichtbaren Screenshot aktiv? Der App-Default 'ruhig' und 'neutral' zeigen die Kreuzung; 'saoi9' (Liang) loest sie fuer diesen Chunk.
  - Die Analyse prueft nur Paare, keine Selbstueberschneidung einer einzelnen Kante. Die 16-Segment-Maeanderform ist mathematisch selbstueberschneidungsfrei; das ist hier nicht die Ursache.
  - Die Raster-IDs sind eine unabhaengige Nachbildung von rasterizeRiverWater (Pixelzentren, Breite/2). Produktions-Rasterung wurde nicht veraendert.
