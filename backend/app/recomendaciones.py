"""Recomendaciones de seguridad por nivel de riesgo.

Basadas en las guías generales de Protección Civil (CENAPRED / SINAPROC) para
inundaciones. Deben revisarse con Protección Civil de Tabasco.
"""

RECOMENDACIONES = {
    0: {
        "titulo": "Riesgo bajo",
        "resumen": "No se esperan inundaciones. Es buen momento para prepararte.",
        "acciones": [
            "Arma tu mochila de emergencia: documentos en bolsa hermética, agua, linterna, botiquín y medicamentos.",
            "Ubica el refugio temporal más cercano y la ruta para llegar a él.",
            "Limpia coladeras y desagües frente a tu casa; no tires basura a la calle.",
            "Acuerda con tu familia un punto de reunión y un contacto fuera de la ciudad.",
        ],
    },
    1: {
        "titulo": "Riesgo moderado",
        "resumen": "Pueden presentarse encharcamientos. Mantente atento a los avisos oficiales.",
        "acciones": [
            "Revisa que tu mochila de emergencia esté completa y a la mano.",
            "Sube a lugares altos documentos, aparatos eléctricos y objetos de valor.",
            "Carga tu celular y una batería externa.",
            "Evita circular por calles con agua acumulada.",
            "Sigue los comunicados de Protección Civil y CONAGUA.",
        ],
    },
    2: {
        "titulo": "Riesgo alto",
        "resumen": "Es probable que tu zona se inunde. Prepárate para evacuar.",
        "acciones": [
            "Ten lista tu mochila y prepara a niñas, niños, personas mayores y con discapacidad para salir.",
            "Desconecta la electricidad y cierra la llave del gas si el agua comienza a entrar.",
            "Coloca costales en puertas y protege tus pertenencias en la parte más alta.",
            "No cruces calles ni puentes con corriente: 15 cm de agua en movimiento pueden derribarte.",
            "Atiende las indicaciones de las autoridades y ubica el refugio temporal.",
        ],
    },
    3: {
        "titulo": "Riesgo muy alto",
        "resumen": "Inundación inminente o en curso. Evacúa si las autoridades lo indican.",
        "acciones": [
            "EVACÚA hacia un refugio temporal o zona alta si las autoridades lo indican.",
            "Lleva tu mochila de emergencia y no regreses por pertenencias.",
            "No camines ni manejes por zonas inundadas; aléjate de cables y postes caídos.",
            "Si quedas atrapado, sube al punto más alto y pide ayuda al 911.",
            "No consumas agua de la llave ni alimentos que hayan tenido contacto con el agua.",
        ],
    },
}

CONTACTOS = [
    {"nombre": "Emergencias", "telefono": "911"},
    {"nombre": "Denuncia anónima", "telefono": "089"},
]


def mensaje_alerta(nombre_zona: str, nivel: int, anterior: int) -> tuple[str, str]:
    rec = RECOMENDACIONES[nivel]
    if nivel > anterior:
        titulo = f"⚠️ {rec['titulo']} en {nombre_zona}"
        cuerpo = f"{rec['resumen']} {rec['acciones'][0]}"
    else:
        titulo = f"Riesgo disminuyó en {nombre_zona}: {rec['titulo'].lower()}"
        cuerpo = "Las condiciones mejoran. Mantente informado y no regreses a zonas inundadas hasta que sea seguro."
    return titulo, cuerpo
