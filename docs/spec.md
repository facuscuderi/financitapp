# Spec de Facu (copia en texto del Google Doc)

> Copia del 14/12/2026 del doc `1S5OYMUGzkZD4sNlyLmwXOrDwEAfDXe9qaajc5HBROmQ`. Si Facu lo actualiza, volver a bajarlo.

Voy a desarrollar una web estilo dashboard para poder administrar de manera mas: eficiente, organizada, rápida y clara todas mis finanzas. Esto incluye toda la parte de “finanzas personales” (ingresos, egresos, gastos en conjunto con familia, gastos recurrentes, cuotas, recurrentes y cuotas con familia, etc) y por otro lado, la parte de inversiones, donde la idea es trackear y tener bien mapeado al detalle mis inversiones, que tengo, cuanto, desde cuanto, vendi, compre, en que plataforma, accion? cedear? fondo? cripto? etc. 

Respecto a finanzas personales tengo un sheets trackeado desde 2019, con mas/menos detalle a medida que avanzo el tiempo pero la idea es que leas toda esa base y arranque este proyecto con toda esa data vieja traerla aca mucho mas viva y darle una visual de mi vida financiera desde 2019 a hoy y luego yo continuar esta carga dia a dia.

Respecto a inversiones, empece a trackearlo bien hace menos tiempo, desde inicio 2026 lo q es acciones (tengo todo en balanz). Te podria loguear mi cuenta y bajas y ves todo el histórico de la cuenta para tomar toda la info?

La carga de datos

Automatizada
Con carga automatizada lo que quiero analizar viabilidad es, hoy yo pago y transfiero SIEMPRE desde: mercadopago y app modo, (con banco santander) y ponele q alguna vez pago o transfiero desde la app del banco. Tamb muchos pagos con credito en lugares fisicos desde apple pay nfc digamos. entonces, de esto, que podria automatizar? ej, voy a la fiambreria, le transfiero desde mp, se realiza la transf, hay chance q entre directo al “daily” como q pague en fiambreria x plata a x hora? o hago un pago con qr con modo con “saldo en cuenta” en fabrica d pastas, puede ir a daily? si es debito/saldo en cuenta va a daily, si es credito entra siguiente mes.
Aca entra un tema, tal vez pago en fiambreria una transf por ej no se, 20.000 pero esa compra es mitad gasto mio mitad gasto de Agos mi novia, entonces en mi gasto entran 10.000, los otros 10.000 no son gasto mio. (todo lo daily de “novia” no lo cargamos como q ella me debe, eso es solo para los gastos de credito, lo daily por ahora lo manejamos en otra app, a futuro tal vez se puede hacer algo compartido entre cuentas con esta app y q ella tenga cuenta, por ahora no voy a entrar aca pero esta bueno dejar la basecita contemplada) entonces habria q ver como hacemos q yo “avise” che esto es solo la mitad no todo, o tal vez si, che este es todo xq es toda una compra mia.

Manual
Acá bueno, toda la data tiene q poder cargarse manual y editarse, obvio cuanto mas pueda ser automatico mejor pero yo tengo q tener total manipulacion d todo para casos raros poder modificarle a mano todo. tmb borrar o lo q sea.

Familia
Hay cosas que compro con por ej, mis hermanas, ej, regalos, compramos 1 electrodomestico para mi mamá, sale 100.000, lo paga Agustina en 3 cuotas y lo dividimos entre nosotros 3. En ese caso, yo pagaria durante los siguientes 3 meses 11.111,11 q seria un tercio de la cuota mensual.

Tamb, agus paga netflix, entonces, todos los meses es algo que debo pasarle a ella, se suma a la “cuenta” que tengo con ella, y ese monto de netflix actualiza mensual, no es siempre el mismo, asi q ella a principio d mes me dice sale X y yo lo ajusto veo el total y le transfiero, pensemos una experiencia piola para este tipo de “cuentas familiares” para tener con agus y q pueda hacer por ej con yami tmb mi otra hermana.

Clave esto q a veces por ej yo pago algo, entonces se anota y se reduce de lo q le debo, y.. o le paso menos o ella me tiene q pasar a mi.
Lo que tiene esto, es q yo lo tengo como apartado ahi apra saber la cuenta, pero tmb anoto esto es la solapa del excel “gasto global” xq ahi tengo bien mapeadito mi gasto total, y lo otro es como un “aislado” de esa cuenta puntual.

una funcionalidad re puntual para esto q quiero, poder hacer un print con un boton de la tablita del listado de gastos + lo q debo pagarle yo o ella a mi para mandarsela y q vea, que este piola y en buena calidad, y se pueda tipo copiar la img para pegar o compartir por wp y mande directo la captura.


Novia
A diferencia de la familia, acá quería un apartado aparte, todo lo de familia va aca tambien xq tenemos ese tipo de gastos q dividimos entre 2, ej ahora estoy pagando yo 6 cuotas de un vuelo, la idea es q x ej dsp ella pague 6 cuotas d un hotel y medio se equipare el fee mensual q me debe. pero funciona igual q lo otro.

Lo diferente: Acá tenemos mucho gasto en conjunto pero gasto diario, ej, compramos comida los findes, compramos helado, una boludes, salimos a cenar y pagamos con debito (si es credito va al gasto mensual)

Aplica igual q familia: Lo que tiene esto, es q yo lo tengo como apartado ahi apra saber la cuenta, pero tmb anoto esto es la solapa del excel “gasto global” xq ahi tengo bien mapeadito mi gasto total, y lo otro es como un “aislado” de esa cuenta puntual.

todo lo daily de “novia” no lo cargamos como q ella me debe, eso es solo para los gastos de credito, lo daily por ahora lo manejamos en otra app, a futuro tal vez se puede hacer algo compartido entre cuentas con esta app y q ella tenga cuenta, por ahora no voy a entrar aca pero esta bueno dejar la basecita contemplada

una funcionalidad re puntual para esto q quiero, poder hacer un print con un boton de la tablita del listado de gastos + lo q debo pagarle yo o ella a mi para mandarsela y q vea, que este piola y en buena calidad, y se pueda tipo copiar la img para pegar o compartir por wp y mande directo la captura. (para los gastos del mes)





APIS
todo gratis quiero.

Dólar
Deberiamos buscar un servicio que traiga los dolares en tiempo real, para luego sacar mi ingreso/egreso y tmb para todo lo de inversiones en usd , osea, manejamos ars pero podemos ver en usd tmb.

Cripto
Servicio que traiga precio compra/venta de las cripto, por ahora tengo btc, usdt, nexo, pero bueno contemplar alguno piola por si dsp tengo mas. BTC lo tengo en binance. NEXO y USDT en nexo, generando staking, hay chance de tener actualizado mi saldo de nexo? porq todos los dias me genera interes, como podriamos hacer esa actualizacion? hoy en el excel 1 vez por mes lo escribo a mano pero es poco claro y paja eso.

Cedears / Fondos
Lo tengo todo en balanz, entiendo no hay chance de ver d ahi, pero deberiamos traer de algun lado esta info de cedears y fondos

Tipos de datos
todos estos pueden ser los variables de novia, osea, pueden ser el total o puedo compartirlo con agos

Daily
Son todos los gastos tipo transferencia que tengo en el mes, estan en “daily track” como un apartado diferenciado, listados todos x mes, tal vez faltaria fecha d eso, estaria piola tenerlo, y el total de los gastos del mes dsp se deberian consumir del gasto global como 1 solo num recolectado de ese total. aca solo entran “debitos” del mes, si algo es credito va en mes siguiente.

Recurrente
Gastos que son de todos los meses, hoy estan en gasto global con bold e italic primeros ej, spotify, socio boca, etc.

Cuotas
Estos arrancan 1 mes y terminan en el mes d sus cuotas, pueden ser entre 2 y 24 cuotas. depende cuando vence la tarjeta es el mes q inicia, eso es clave, el tema es como hacer q sepas cuando vence mi tarjeta siempre, gran tema..

Único del mes
Este es un pago q entra el sig mes del q estoy, se hizo con credito, pero no es cuota, es uno unico, ej sali a cenar y pague con credito entra al otro mes pero es unico.


Vivir solo
Hoy esto es una page aparte pero me dejo de gustar así, osea, quiero que viva como un gasto recurrente fijo tal vez con una ui que lo diferencia del recurrente tipico ej no se, “socio Boca”. 


Freelance
Acá tenia armado una page especifica para mapear lo que facturaba, ahora hace bastante no lo hago pero me parece clave armarlo, y ademas d aca dsp consumia el dato del ingreso neto descontando impuestos y lo mostraba en la page d gasto global como ingreso freelance. Clave tener una pagina exclusiva para esto por si a futuro sigo facturando tener algo prolijo armado.


Inversiones
Esto va a vivir en el mismo mundo, porque aplica a finanzas, pero es otro apartado diferente a “finanzas personales” por asi llamarlo, eso es “inversiones”.
La clave aca es que tengamos toda la parte de carga, bien completa, y toda la parte de preview bien piola. Tenemos el mundo cripto y el mundo “tradicional” de acciones, cedears, fondos, etc. Deberian levemente diferenciarse pero convivir en una tabla total. ver tipo “Total” “Tradicional” “Cripto” y filtrar asi, o una cosa asi para ver lo diferente. 
Tambien filtros por 24hs, semana, mes, 6 mes, 1a, historico. el beneficio historico clave dato tmb.
Ver como se resuelve cuando, vendo algo y lo saco de “inversion” para gastar. vs ver cuando vendo algo para comprar otra cosa, ej, vendo META para comprar GOOGL o Vendo una cripto para comprar una accion, oal revez, una accion a cripto o un fondo lo vendi hace poco y compre 3 acciones diferentes, cosas asi.. ver como se resuelven y q impacten correcto dsp en los graficos y demas.
a su vez, ver como impacta todo esto en nexo, donde estoy generando staking flexible y fixeado. todos los dias tengo ingresos por rendimiento, no se como podria actualizar esto para q este tipo en vivo.. y a su vez, el fixed cada 3 meses me entrega una ganancia.



UI
Párrafo inicial e importante, el pixel perfect importa, el diseño slop no es bienvenido, cada micro interacción y detalle importa, nada de ser generalista. Desktop es lo mas importante, pero en mobile debe verse correcto. 
Toda la ui/design system/pantallas se deberan armar en claude design y tener eso como “fuente de la verdad” siempre, y primero valido yo ahi y luego recien se arma un plan para desarrollar eso. El orden ahora va a ser tener bien definido el branding > construir el ds > construir pantallas. > landing unlog > login
Branding
Antes de arrancar con todo, vamos a empezar por acá, el branding de la marca, color, tipografía, ilustraciones, sistema iconográfico, logo y favicon, icon de pwa ios/android + todo lo q consideres que debemos definir antes de arrancar cualquier componente. 
Vamos a tener un dashboard típico, sidebar izq (se puede dragear y mover) y a la derecha el contenido. Ese contenido de la derecha, respecto a la ui, me encanta los que le meten un radius al contenido y queda como “contenido” ese container con radius. Y siempre ocupa el 100% del espacio que tenga, aplica a todas las pages.
Sistema iconográfico, vamos a usar la lib https://solar-icons.dev/es en su versión “linear” siempre.
Gráficos, esto es algo que amo y muy importante para mi, quiero gráficos lindos, interesantes, no los típicos aburridos (Desde lo visual digo). Puede ser de barras, de lineas, torta, etc, todo lo que aplique a cada cosa, pero la ui tiene que ser bien tech/fintech, gráficos bien copados.
Me gustaria tener un sistema de ilustraciones custom tambien, ya se para landing page unlog (q por ahora no va a tener tanta vida xq la onda ahora es q esto sea solo para mi, pero va a a haber algo, mismo un login) como tmb para la parte logueada, ej, modales, sheets, empty states, errores, detallecitos en X lugares, tipo “gasto cargado” success de cosas, no se, lugares donde vaya una ilustracion me encantaria q sean custom mías, super minimalistas, financieras y tech. Para esta construcción personalizada te dejo un artifact d como se armaron: Guía para ilustraciones vectoriales a medida  de como arme en otro proyecto ilustraciones, que son animadas, puede ser animadas o estaticas, tal vez en todo animadas es un monton, arma vos esa regla como sea mejor.  Esta es la web donde estan esas ilus: https://www.facundoscuderi.com/ ej “hoy en modo” hay 3 cards q tienen 3 animadas muy lindas, dejo la guia (importante, no tienen que ser exactamente con esa “onda” es importante esto, es solo una refe.
Vamos a ser light y dark, preferencia por sistema pero una seccion de configuracion tiene q existir en el dashboard, donde desde ahi configures el theme, armemos una ui linda para el toggle, algo piolita como microinteracciones al dragearlo etc.
microinteracciones! Esto me apasiona, los detalles son todo. en determinados clics, al abrir cosas, cuando sale un modal, un sheet, cuando agregas algo, cuando lo borras, cuando buscas, cuando algo carga, refresca. switchea etc, pensemos bien smooth, detallecito, cosita chiquita que es hermosa de ver. super profesional, cero exagerada, cero slop de ia. Los hovers con el mouse tambien, pero solo cuando amerite o por algun caso puntual q el hover haga algo puntual.
logos de: criptomonedas, cedears, etc, me gustaria analizar algun servicio q nos de por api los logos y poder mostrar en mi parte de inversion x ej, tengo tesla, meta etc sus logos, mismo caso cripto. algo gratis que tenga todo esto para traerlo? compro una nueva accion q no tengo, pum, ya esta su logo por la api, y asi.
Lo que me imagino en general es algo minimalista, pero premium y custom, escala de grises bien copada, con varios matices, ya sea light o dark, y va a predominar esto. Color primario usaria 1 solo y en pocas ocasiones, seria mas de detalles o cosas puntuales.
Para data, obvio, verde y rojo, con todas sus escalas necesarios, como tamb para success y error.






Anti slop - TASTE IS ALL.
Este apartado, como product designer es elemental para mi, va a tener que tener enfasis supremo en todo el proyecto, es la base de todo.
Arrancamos por esta web https://antiwebslop.com/patrones-de-slop leete esos patrones y aprende que nada de eso es algo que debas replicar, es decir, todo es es slop, feo, asco, repetido en todos, nosotros tenemos que ser mejores. Lee TODAS esas y tenelas como tests/reglas para nunca aplicar nada de eso, si yo te pido de algo de eso y choca, lo debatimos y vemos si anulamos alguna de esas reglas, pero de base, que todo eso este prohibido que me lo diseñes y muestres directamente.


Parte técnica
Repo de github: https://github.com/facuscuderi/financitapp

Host en: Cloudflare, esta conectado el mcp

ui: soy diseñador, por ende, nada de estar atado a una lib con componentes basicos y q tienen todas las webs, vamos a tener un design system propio. Ver apartado UI.

stack tecnico: fijate lo que consideres mejor, necesito que sea algo super rapido, bien cacheado, nada de esperar mil horas para switchear entre paginas o cuando cargo cosas.

back: supabase, por ahora tengo el conector en otra cuenta, cuando necesites entrar switcheo y te doy acceso con mcp al proyecto: https://omddarsajjgyhezclhvn.supabase.co

sheet d gastos personales
https://docs.google.com/spreadsheets/d/1gXf-wQCvCcpESfo3kp0d8BoDf-hv6NzOBxj11KHkFUk/edit?usp=sharing


Referencias visuales
- https://x.com/yasirahmadnoori/status/2131783095707988376
- https://www.paneloui.com/components/dashboard-pages-3
