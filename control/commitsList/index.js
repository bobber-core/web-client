
// import { CommitsList } from '/lib/bobber/control/commitsList/index.js';


import bobber from '/lib/bobber/bobber.js';

import { EntityList } from '/lib/bobber/control/entityList/index.js';

import { ToggleButtons } from '/lib/bobber/control/toggleButtons/index.js';

import { OverlayAreas } from '/lib/bobber/control/overlayAreas/index.js';

import valueByPath from '/lib/bobber/utils/valueByPath.js';

import pointerHelper from '/lib/bobber/utils/pointerHelper/index.js'; 


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


/**
 * @param {CanvasRenderingContext2D} ctx - Контекст рисования Canvas
 * @param {Array} commits - Отсортированный массив коммитов
 * @param {Object} nodeCoords - Карта рассчитанных координат для каждого ID коммита
 */
function drawGraphLogic( ctx, commits, nodeCoords ) {

	if( commits.length === 0 ) return;

    // Очищаем холст перед отрисовкой
    ctx.clearRect( 0, 0, ctx.canvas.width, ctx.canvas.height );

    // 1. ОТРИСОВКА ЛИНИЙ ВЕТОК ( Кривые Безье )
    commits.forEach( commit => {

        let child = nodeCoords[ commit.id ];

        if( !child || !commit.parents ) return;
        
        commit.parents.forEach( parentId => {
            
			let parent = nodeCoords[ parentId ];
            
			if( !parent ) return; // Если родитель не найден в текущем слепке, пропускаем
            
            ctx.beginPath();
            ctx.moveTo( child.x, child.y );
            
            if( child.x === parent.x ){
                
                // 🔥 ЧЕСТНЫЙ ФИЛЬТР ПО ДОРОЖКЕ АВТОРА:
                // Выбираем только те коммиты, которые лежат строго на этой же вертикальной линии X
                let sameTrackCommits = commits.filter( c => nodeCoords[ c.id ]?.x === child.x );
                
                // Находим индексы текущего коммита и его родителя внутри этого чистого подсписка
                let childTrackIdx  = sameTrackCommits.findIndex( c => c.id === commit.id );
                let parentTrackIdx = sameTrackCommits.findIndex( c => c.id === parentId );
                
                // Если в рамках своей дорожки они стоят НЕ друг за другом (разница индексов > 1),
                // значит между ними есть коммит ТОГО ЖЕ автора — это истинный прыжок, гнём петлю!
                let isTrueLeapfrog = Math.abs( parentTrackIdx - childTrackIdx ) > 1;

                if( isTrueLeapfrog ){
                    // Истинный прыжок через своего: обводим дугой справа
                    let loopOffset = 45; 
                    ctx.bezierCurveTo(
                        child.x + loopOffset, child.y + ( parent.y - child.y ) * 0.25,
                        parent.x + loopOffset, child.y + ( parent.y - child.y ) * 0.75,
                        parent.x, parent.y
                    );
                } else {
                    // На своей дорожке они соседи (даже если в общем списке между ними чужаки) — строгая прямая струна!
                    ctx.lineTo( parent.x, parent.y );
                }

            } else {

                // Если авторы разные — рисуем твой фирменный плавный переход Безье между дорожками
                ctx.bezierCurveTo(

                    child.x, child.y + ( parent.y - child.y ) * 0.4,
                    parent.x, child.y + ( parent.y - child.y ) * 0.6,
                    parent.x, parent.y

                );

			}
            
            ctx.lineWidth = 3;
            ctx.strokeStyle = parent.color; // Линия красится в цвет родительского трека
            ctx.globalAlpha = 1.0; 
            ctx.stroke();

        });
    
	});

    // 2. ОТРИСОВКА СЕКТОРНЫХ МЕТРО-ПИРОГОВ ДЛЯ МЕРЖЕЙ И ЯДЕР КОММИТОВ
    commits.forEach( commit => {

		let child = nodeCoords[ commit.id ];

		if( !child ) return;

        let isMerge = commit.parents && commit.parents.length > 1;

		ctx.globalAlpha = 1.0;
        
        if( isMerge ){

			// Если родителей больше одного — собираем секторный метро-пирог
            let totalSectors = commit.parents.length;
            let angleStep = ( 2 * Math.PI ) / totalSectors;
            let outerRadius = 24; 
            let sectorColors = [];
            
            commit.parents.forEach( parentId => {
                
				let parent = nodeCoords[ parentId ];

                if( parent ) sectorColors.push( parent.color );

            });
            
            for( let i = 0; i < totalSectors; i++ ){

                let startAngle = i * angleStep - Math.PI / 2;
                let endAngle = ( i + 1 ) * angleStep - Math.PI / 2;
                
                ctx.beginPath();
                ctx.moveTo( child.x, child.y );
                ctx.arc( child.x, child.y, outerRadius, startAngle, endAngle );
                ctx.closePath();
                ctx.fillStyle = sectorColors[ i ] || child.color;
                ctx.fill();

            }
            
            // Четкая темная обводка поверх метро-пирога, чтобы разделять узлы
            ctx.beginPath();
            ctx.arc( child.x, child.y, outerRadius, 0, 2 * Math.PI );
            ctx.strokeStyle = '#21252b';
            ctx.lineWidth = 2;
            ctx.stroke();

        }

        // Внутреннее тёмное ядро ноды коммита (радиус 15px), куда ляжет ID
        let innerRadius = 15;
        ctx.beginPath();
        ctx.arc( child.x, child.y, innerRadius, 0, 2 * Math.PI );
        ctx.fillStyle = '#21252b'; 
        ctx.fill();

        if( !isMerge ){

			// Если обычный коммит (не мерж) — делаем ему цветное кольцо
            ctx.strokeStyle = child.color;
            ctx.lineWidth = 3; 
            ctx.stroke();

        }

        // Вывод короткого ID коммита (4 символа) строго по центру круга
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Безопасно режем ID (на случай, если прилетит кастомный короткий ID вроде 'ORPHAN')
        let shortId = commit.id.substring( 0, 4 ).toUpperCase();

		ctx.fillText( shortId, child.x, child.y );

    });

}



let scopeNameClass = 'CommitsList';

class CommitsList extends EntityList {

	authorsMap = new Map();

    authorTracks = {};

    nodeCoords = {};

    trackColors = [ "#61afef", "#e06c75", "#98c379", "#d19a66" ];

    rowHeight = 55;
    colWidth = 120;
    gapWidth = 20;

    constructor( prop, opts, parent ){

        super( prop, opts, parent );

		prop.pathViewMode ??= `${prop.name}ListViewMode`;

		valueByPath.set( opts, prop.pathViewMode, 'list' );
		
        this.initAuthorsData();

    }

    buildContainerNodes(){

		let container = super.buildContainerNodes();

		let { prop, nodes, opts } = this;

		container.classList.add( 'commits-list' );

		{ // Вывод кнопки переключения режима отображения

			let imap = [ 'panel' ];

			let items = {

				panel: {

					name: 'historyOverlayAreas',
					type: 'overlayAreas',
					containerTeg: 'li',
					areas: {
						bottomRight: [ 'view' ]
					},
					items: {
						view: {
							name: `${prop.name}-view-toggle`,
							type: 'toggleButtons',
							mode: 'single',
							itemsAttr: {
								type: 'button',
								isDefault: false,
								className: "btn btn-overlay"
							},
							items: {
								list: {
									tooltip: "Отображать списком",
									isDefault: true,
									icon: 'bi-list-ul',
									value: "list",
								},
								graph: {
									tooltip: "Отображать графом",
									icon: 'bi-diagram-3',
									value: "graph"
								}
							}
						}
					}
				}

			};

			this.displayItems( items, opts, imap, nodes.list );	

		}

        return container;

	}

	getContainer(){

		let container = this.buildContainerNodes();

        this.subscribeEventHandlers();

        return container;

    }

    initAuthorsData() {

		let { opts, prop, authorsMap } = this;

		let dataList = valueByPath.get( opts, prop.pathData, [] );

		authorsMap.clear();

		this.authorTracks = {};

        let trackIndex = 0;

        dataList.forEach( commit => {

			let author = commit.author;

			let { id } = author ?? {};
 
            if( id ){

				if( !authorsMap.has( id ) ){

					authorsMap.set( id, author );

                    this.authorTracks[ id ] = trackIndex++;

                }

            }

        });

    }

    viewMode(){

        let { prop, opts, nodes, controlsList } = this;

        let mode = valueByPath.get( opts, prop.pathViewMode, 'list' );

        let overlayAreas = controlsList.find( s => s.prop.type === 'overlayAreas' );

        if( mode === 'graph' ){

            nodes.list.style.display = 'none';

            if( !nodes.graph ){

                this.renderGraphView();

            } else {

                nodes.graph.style.display = '';

            }

            overlayAreas?.moveToParent?.( nodes.graph );

        } else {

			if (nodes.graph) nodes.graph.style.display = 'none';

			nodes.list.style.display = '';

            overlayAreas?.moveToParent?.( nodes.list );

        }

    }

    renderGraphView(){

		let { opts, prop, nodes, container, authorsMap, authorTracks, trackColors } = this;

        let dataList = valueByPath.get( opts, prop.pathData, [] );

        let commits = dataList.concat().sort( (a, b) => a.createdAt - b.createdAt ).reverse(); // Сортировка от старых к новым и разворот

        let ulNode = nodes.graph = document.createElement( 'ul' );
        ulNode.className = 'list';

        let boardNode = document.createElement( 'li' );
		boardNode.dataset.area = `graph-board`;


        // Рассчитываем количество колонок на основе реально найденных авторов
        let totalTracks = Math.max(Object.keys( authorTracks ).length, 4);

		container.style.setProperty( '--grap-total-tracks', `${totalTracks}` );
		container.style.setProperty( '--grap-row-height', `${this.rowHeight}px` );
		container.style.setProperty( '--grap-col-width', `${this.colWidth}px` );
		container.style.setProperty( '--grap-gap', `${this.gapWidth}px` );

        // Рендерим динамическую шапку авторов (колонки)
        let authorsNode = document.createElement( 'div' );
        authorsNode.className = 'authors';

        let idx = 0;
        authorsMap.forEach( author => {

			let authorNode = document.createElement( 'div' );

			let color = trackColors[ idx % trackColors.length ];

			authorNode.style.setProperty( '--local-color', color );
			authorNode.style.setProperty( '--local-background', `${color}1A` );

			authorNode.textContent = author.name || "---";

			authorsNode.append( authorNode );

			idx++;

        });

        let canvas = document.createElement( 'canvas' );
        canvas.width = ( totalTracks * this.colWidth ) + ( ( totalTracks - 1 ) * this.gapWidth );
        canvas.height = commits.length * this.rowHeight;

        boardNode.append( authorsNode, canvas );

        ulNode.append( boardNode );

        nodes.list.insertAdjacentElement( 'beforebegin', ulNode );

        this.nodeCoords = {}; // Расчет сетки координат нод

        commits.forEach( ( commit, index ) => {

            let authorId = commit.author.id;
            let track = authorTracks[ authorId ] ?? 0;
            let x = ( track * ( this.colWidth + this.gapWidth )) + ( this.colWidth / 2);
            let y = ( index * this.rowHeight ) + ( this.rowHeight / 2 );
			let color = trackColors[ track % trackColors.length ];

            this.nodeCoords[ commit.id ] = { x, y, color, track, commit };

        });

        drawGraphLogic( canvas.getContext('2d'), commits, this.nodeCoords ); // Отрисовка

		canvas.addEventListener( "click", e => {

			//console.log( '[canvas.onclick]' );

			let { nodeCoords } = this;

            let rect = canvas.getBoundingClientRect();
            let clickX = e.clientX - rect.left;
            let clickY = e.clientY - rect.top;

            Object.keys( nodeCoords ).forEach( key => {

				let coord = nodeCoords[ key ];

                let distance = Math.sqrt( Math.pow( clickX - coord.x, 2 ) + Math.pow( clickY - coord.y, 2 ) );

                if( distance <= 24 ){

					let targetRowNode = nodes.list.querySelector( `[data-id="${coord.commit.id}"]` );

					if( targetRowNode ){

                        EntityList.buildElemDetailNodeByElemListNode( targetRowNode, e );

                    }

                }

            });

		});

        canvas.addEventListener( "mousemove", e => {

			//console.log( '[canvas.onmousemove]' );

			let { nodeCoords } = this;

            let rect = canvas.getBoundingClientRect();
            let mouseX = e.clientX - rect.left;
            let mouseY = e.clientY - rect.top;
            let isOverNode = false;

            for( let key of Object.keys( nodeCoords ) ){

				let coord = nodeCoords[ key ];

				let distance = Math.sqrt( Math.pow( mouseX - coord.x, 2 ) + Math.pow( mouseY - coord.y, 2 ) );

				if( distance <= 24 ){

					isOverNode = true;

                    break;

                }

            }

            canvas.style.cursor = isOverNode ? 'pointer' : 'default';

        });


		bobber.nodeContexter.set( boardNode, { canvas } );

	}


	subscribeEventHandlers(){

		super.subscribeEventHandlers();

		let { prop, opts, nodes, container, nodeCoords } = this;

		let handlers = this.eventHandlers = this.getParentEventHandlers( container );

		handlers.button( `${prop.name}-view-toggle`, 'click', ( button ) => {

			let control = bobber.nodeContexter.get( button ); if( !control ) return;

			let mode = control.parentControl.getValue();

			valueByPath.set( opts, prop.pathViewMode, mode );

			this.viewMode();

        }, this, scopeNameClass  );

		handlers.area( 'graph-board', 'pointerdown', ( area, ctx ) => {

			let context = bobber.nodeContexter.get( area ); if( !context ) return;

			let { originalEvent: e } = ctx;

			let rect = context.canvas.getBoundingClientRect();
			let mouseX = e.clientX - rect.left;
			let mouseY = e.clientY - rect.top;

			let clickedOnNode = Object.keys( nodeCoords ).some( key => {

				let coord = nodeCoords[ key ];

				return Math.sqrt( Math.pow( mouseX - coord.x, 2 ) + Math.pow( mouseY - coord.y, 2 ) ) <= 24;

			});

			if( clickedOnNode ) return;

			pointerHelper.startScroll( e, area );

        }, this, scopeNameClass  );

	}

}



bobber.controls.register( 'commitsList', CommitsList );

export { CommitsList };