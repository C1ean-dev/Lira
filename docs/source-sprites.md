# Folhas originais e recortes XML

O catálogo versão 3 guarda os PNGs originais uma única vez. Cada quadro é um
elemento XML `<Sprite image="...png" x="..." y="..." width="..." height="..."/>`.
A ordem dos elementos nas listas de direção e animação define a reprodução,
inclusive quadros repetidos. As versões anteriores continuam legíveis.

`spriteFrame` e `readSpriteFrame` fazem a ligação entre o XML e a referência usada
em memória. O carregador decodifica a folha e desenha a região em um canvas em
memória. As prévias DOM e os editores materializam uma URL somente quando precisam
de um `<img>`; essas imagens de prévia não são gravadas na biblioteca.

Ao salvar, `compactSourceSprites` compara os pixels antes de reutilizar coordenadas
da folha original. Se uma edição alterou os pixels ou as dimensões de um quadro,
os quadros atuais são reunidos sem redimensionamento em uma folha atualizada.
O catálogo, os metadados do editor e os XMLs recebem as coordenadas correspondentes.
As camadas editáveis, colisões, nomes, identificadores e sequências são preservados.

Cada imagem fica em `assets/library/sprites/<hash>/<hash>.<ext>`, com o SHA-256
calculado a partir dos bytes originais. Cada recorte fica em
`assets/library/sprites/<hash>/<nome>--<id>/sprite.xml`. O XML Sparrow referencia
a imagem compartilhada no diretório pai. Nomes são normalizados para uso em
arquivos e o ID distingue recortes com o mesmo nome. Um asset com quadros em
várias folhas tem um XML em cada folha, com as coordenadas daquela imagem.

O catálogo mantém os hashes das imagens e um mapa opcional `imagePaths` para os
caminhos organizados. Catálogos antigos continuam legíveis em `images/` ou nas
pastas por asset. Ao salvar, o novo catálogo passa a usar os caminhos por hash,
com os arquivos antigos ainda disponíveis para sessões abertas. As transferências
atuais enviam a folha e o XML. Cada participante anuncia a versão do catálogo que consegue ler.
Clientes de catálogo v2 recebem quadros materializados no formato anterior;
clientes anteriores ao protocolo de imagens individuais recebem o atlas legado.
Essas conversões acontecem somente durante a transferência e não alteram a
biblioteca local de folhas originais.

A cópia anterior à migração do projeto fica em `.scratch/source-sprites-before/`.
Imagens antigas sem referências no catálogo são movidas para essa cópia, para que
os recortes individuais não entrem novamente no pacote distribuído.
