# IziLo Lorient

## Presentación

Esta integración trae **IziLo** a Gladys: los autobuses y barcos de Lorient Agglomération (Lorient, Lanester, Plœmeur, Hennebont, Port-Louis, Gâvres…), operados por RATP Dev: las líneas troncales T1a a T5, las lanzaderas del centro, los barcos de la rada B1 a B5 y los autobuses, circuitos escolares incluidos. Da las **próximas salidas, corregidas en tiempo real, con su retraso**, en las paradas que elijas (tres en el formulario, hasta 10 más con un botón), filtradas por línea y dirección. También sigue el **tráfico** de hasta seis líneas (normal, aviso de tráfico, alterado, muy alterado) según las alertas de IziLo: desvíos, paradas sin servicio, obras, horarios especiales. Cada parada y cada línea se convierte en un dispositivo para mostrar en un panel y usar en escenas.

Los datos proceden de los **datos abiertos oficiales de IziLo**, publicados en `transport.data.gouv.fr` bajo la Licence Ouverte 2.0 (Etalab): sin cuenta ni clave. El **horario** (GTFS) se descarga una vez al día si cambió, y la integración lo guarda. El **tiempo real** (GTFS-RT) de toda la red se lee en **una sola petición para todas las paradas seguidas**, cada minuto por defecto (cada 10 minutos mientras ninguna parada anuncie nada en la próxima media hora, de noche). Las alertas se leen cada 5 minutos.

Una salida se **sigue en tiempo real** en cuanto su viaje está en curso o a punto de salir: se dan su hora estimada y su retraso. Antes es el **horario**, marcado «(teórico)». Se avisa de los **viajes suprimidos** y de las **paradas sin servicio** (desvíos).

Es una integración **en la nube**: contacta con `www.data.gouv.fr` / `s3.eu-west-1.amazonaws.com` (files.orchestra.ratpdev.com) (horario), `feed-rdla-lorient.ratpdev.com` (tiempo real, el servidor de RATP Dev, el operador de la red) y `proxy.transport.data.gouv.fr` (alertas). Nada más sale de tu red.

## Requisitos

- Gladys Assistant 5.3.0 o posterior.
- Nada más: los datos abiertos de IziLo no piden cuenta ni clave.

## Configuración

| Campo                   | Qué escribir                                                                                                               |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Parada 1, 2, 3          | El nombre de la parada tal como aparece en ella («Merville», «Gare d'Echanges») o el identificador de un andén («MERV1»).  |
| Línea                   | Solo esta línea: «T2», «31», «B4» o «Navette 1». Vacío: todas las líneas de la parada.                                     |
| Dirección               | Solo los destinos que contienen estas palabras: «Parc des Expositions», «Les Pins \| Kerguillette». Vacío: ambos sentidos. |
| Líneas seguidas         | Las líneas cuyo tráfico sigues, seis como máximo: «T1a, T2, B4, Navette 1».                                                |
| Lectura del tiempo real | Cada 30 segundos, cada minuto, cada 2 minutos o cada 5 minutos.                                                            |
| Idioma de los textos    | Nombres de los dispositivos, resúmenes y salidas de las escenas. Los nombres de paradas y los avisos quedan en francés.    |

Una parada reúne los andenes de un mismo nombre en un mismo lugar: «Merville» (andenes MERV y MERV1) da los dos sentidos de las líneas que pasan por allí. Los andenes del intercambiador principal, de «Gare d'Echanges - Quai A» a «Quai D», forman una sola parada, «Gare d'Echanges». Si el mismo nombre existe en varios lugares («Kerihuel», en cuatro lugares), forma varias paradas: escribe entonces el identificador de uno de sus andenes, o su código («kerihuel-2»). Los identificadores de andén son palabras («GARE», «MERV1», «GE-B»): escríbelos tal cual, o en minúsculas solo si contienen una cifra o un guion («merv1», «ge-b»); «gare» solo se lee como un nombre de parada. El botón **Buscar una parada** da las paradas que contienen unas palabras, con los identificadores de sus andenes y sus líneas («Gare d'Echanges [GE-A, GE-B, GE-C, GE-D] → T1a, T1b, T2, T3, …»), y el código que hay que escribir cuando el nombre existe en varios lugares («Kerihuel (kerihuel-2) [KHUEL] → 358»). Bastan unas palabras cuando una sola parada las contiene. **Probar la conexión** vuelve a pedir el horario y lee al momento cada parada y cada línea.

Una línea se escribe como en el vehículo: «T2», «ligne T4a», «31», «40E» (circuitos escolares). Los barcos son «B1» a «B5» («bateau 4» también vale), las lanzaderas del centro «Navette 1» y «Navette 2» («N1» también vale). «T1» solo es ambiguo: escribe «T1a» o «T1b».

Más paradas que las tres del formulario (casa, trabajo, colegio…): **Añadir una parada** toma los mismos tres campos — parada, línea, dirección — y sigue hasta 10 paradas más. **Listar las paradas** muestra todas las paradas seguidas, numeradas; **Quitar una parada** toma ese número (o el nombre). Las paradas añadidas se guardan en la configuración de Gladys y siguen así sus copias de seguridad.

## Uso

### Dispositivos

En la pestaña **Descubrir**, crea los dispositivos que quieras:

- **IziLo \<parada\>**, por ejemplo «IziLo Merville (T2 → Parc des Expositions)» o «IziLo Gare d'Echanges»: la próxima salida en texto («T2 → Parc des Expositions · 3 min (+2 min de retraso)»), la espera de la próxima salida y de la siguiente (minutos) y el retraso de la próxima (minutos, publicado solo si se sigue en tiempo real);
- **IziLo línea T2**, **IziLo barco B4**, **IziLo Navette 1**…: el tráfico en texto («Tráfico alterado: Ligne B4 : Travaux embarcadère de Gâvres du 19/10 au 18/12») y el número de avisos de tráfico en curso.

De noche, sin salida en las tres horas siguientes, el dispositivo muestra la primera salida de la mañana.

### Tráfico

IziLo publica **alertas**: un título, un texto, las líneas afectadas y sus periodos («Travaux Plœmeur : adaptation du réseau du 16/11 au 18/12» para las líneas T4, T4a, T4b, 37 y 206). El estado de una línea viene de su alerta más grave en curso: **muy alterado** para una interrupción, **alterado** para un desvío, paradas sin servicio, un servicio reducido o retrasos, **aviso de tráfico** si no (parada nueva, horarios especiales); **normal** sin alerta. Una alerta que empieza en los tres días siguientes se muestra como «próxima». Una alerta cuenta durante uno de los periodos que publica IziLo. Las alertas de las zonas de transporte a la demanda IZI+ no nombran ninguna línea del horario: ninguna línea las muestra.

### Widgets del panel

![El widget de salidas IziLo en Merville y el widget del tráfico IziLo de las líneas (ilustración generada, no una captura de pantalla)](https://raw.githubusercontent.com/William-De71/gladys-izilo-lorient/main/docs/assets/widgets.es.png)

- **Salidas IziLo**: las próximas salidas de una parada, en compacto. Una fila por línea y destino, con sus dos próximas salidas, cada una con su unidad («2 min · 17 min»; la hora a partir de una hora de espera: «23:55 · 00:05»). Una salida de otro día da su día («mañana 05:30») y se muestra entonces sola. Los viajes suprimidos en la próxima hora y las paradas sin servicio se muestran («7 min · suprimido 22:58 · 22 min») y ponen la fila en naranja, como un retraso de 5 minutos o más. Si una fila es demasiado larga, primero se quita la salida siguiente, luego las supresiones: la próxima salida siempre queda. El ajuste **Trayectos mostrados** fija el número de filas. Elige una parada seguida, o escribe cualquier parada (y una línea) en los ajustes del widget. Con **Varias paradas**, un widget muestra varios dispositivos de parada: los de una misma parada se reúnen bajo su nombre; para paradas distintas, cada parada empieza con una fila con su nombre.
- **Tráfico IziLo**: el estado de cada línea, luego las alertas en curso y las de los tres días siguientes, con su periodo. Toca una tarjeta para el texto completo. Las líneas seguidas, las escritas en los ajustes, o las líneas troncales T1a, T1b, T2, T3, T4 y T5 si no sigues ninguna.

### Escenas

Disparadores, una vez por cambio (la primera lectura solo sirve de referencia):

- **IziLo: salida en breve**: una salida en una parada seguida sale dentro de 2, 3, 5, 10, 15 o 20 minutos, contados sobre su estimación en tiempo real.
- **IziLo: salida suprimida**: un viaje de la próxima hora en una parada seguida está suprimido, o no da servicio a la parada.
- **IziLo: línea alterada**: una línea seguida pasa a alterada o muy alterada.
- **IziLo: fin de la incidencia**: ya no hay ninguna incidencia en curso en la línea.
- **IziLo: nuevo aviso de tráfico**: IziLo publica una alerta sobre una línea seguida, en curso o próxima.

Cada uno da una frase lista, `{{triggerEvent.data.summary}}`, y sus valores (línea, destino, hora, retraso, título, texto, inicio y fin…). Las acciones **IziLo: próximas salidas** y **IziLo: tráfico de una línea** devuelven el mismo tipo de valores, para ponerlos en un mensaje o probarlos en una condición.

Ejemplos:

- Cuando el T2 sale de Merville dentro de 5 minutos → enviarte una notificación al teléfono.
- Cuando el barco B4 está alterado → enviar el resumen en un mensaje.
- Cada día laborable a las 7:30 → leer las próximas salidas de la Gare d'Echanges y hacer que las anuncie el altavoz de la cocina.

### Transporte

Solo nube: los datos vienen de internet. El horario una vez al día, el tiempo real de toda la red en una petición, las alertas cada 5 minutos.

## Solución de problemas

- **«Desconocido o ambiguo»**: usa **Buscar una parada** y copia el nombre exacto o un identificador de andén (un nombre presente en varios lugares pide un identificador de andén o su código, «kerihuel-2»); para una línea, su nombre como en el vehículo («T2», «B4», «Navette 1»); «T1» solo es ambiguo («T1a» o «T1b»).
- **«(teórico)» en una salida**: el viaje aún no se sigue en tiempo real: el flujo de RATP Dev solo contiene los viajes en curso o a punto de salir; la hora es la del horario. De noche, cuando no circula ningún vehículo, el flujo está vacío y todas las salidas muestran el horario: es normal.
- **Ninguna salida en la dirección escrita**: los destinos son los escritos en los vehículos («Parc des Expositions», «Les Pins», «Pen Mané»); vacía la dirección para verlos todos.
- **«Los datos abiertos de IziLo no responden»**: la integración vuelve a intentarlo en cada lectura; mientras tanto, las salidas vienen del horario guardado. El tiempo real viene de RATP Dev, el horario de data.gouv.fr y las alertas pasan por el proxy de transport.data.gouv.fr: uno puede responder mientras otro no.
- **Para avisar de un problema**: pulsa **Diagnóstico** y copia las líneas que empiezan por «IziLo diagnostic» de la pestaña Registros en una issue de GitHub o una respuesta en el foro, con las versiones de Gladys y de la integración.
