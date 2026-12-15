//import pointerHelper from '/lib/bobber/utils/pointerHelper/index.js'; 

"use strict";

import bobber from '/lib/bobber/bobber.js';

import core from '/lib/bobber/utils/core.js';

import { EventHandlers } from '/lib/bobber/utils/eventHandlers.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

let emit = ( node, type, detail) => node.dispatchEvent( new CustomEvent( type, { bubbles: true, detail } ) );

/**
* Отложное выполнение, выполняется перед перерисовкой пикселей
**/
let debouncedExecution = ( handler ) => {

	let queued = false;

	return ( ...args ) => {

		if( queued ) return; // Если кадр уже запланирован, игнорируем спам событий

			queued = true;

			requestAnimationFrame( () => {

				queued = false;

				handler( ...args );

		});

  };

};

let pressStates = new WeakMap();

let pointerHelper = {

    /**
     * Запускает перемещение элемента «на лету», когда событие pointerdown уже произошло.
     * @param {PointerEvent} e - Исходное событие pointerdown из внешнего обработчика
     * @param {HTMLElement} dragElem - Перемещаемый элемент (весь блок целиком)
     * @param {HTMLElement} dragBtn - Ручка/кнопка захвата, на которую вешается capture
     * @param {Object} options - Настройки ограничений, адмитансов и сортировки
     */
    startDrag( e, dragElem, dragBtn, options = {} ){

		if( !e || e.button !== 0 || !dragElem || !dragBtn ) return {};

		if( dragElem.matches('.drag-element') ) return {};

		let { admittance = {} } = options;

		options.useTrash ??= false;

		let config = {
            sorting: options.sorting ?? true,
            admittance: {
                left: admittance?.left ?? 40,
                right: admittance?.right ?? 40,
                top: admittance?.top ?? 40,
                bottom: admittance?.bottom ?? 40
            },
            admittanceDispose: options.admittanceDispose ?? 20
        };

        let listNode = dragElem.parentElement;

		if( !listNode ) return {};

		let eventControl = new AbortController();

        // Фиксируем размеры и координаты списка/элемента на экране в момент старта
        let listRect = listNode.getBoundingClientRect();
        let elemRect = dragElem.getBoundingClientRect();

        let elemWidth = dragElem.offsetWidth;
        let elemHeight = dragElem.offsetHeight;

        // Точный сдвиг курсора относительно левого верхнего угла плашки
        let clickOffsetX = e.clientX - elemRect.left;
        let clickOffsetY = e.clientY - elemRect.top;

        // Храним чистые числовые координаты для исключения NaN ошибок
        let currentPosition = {
			left: elemRect.left,
			top: elemRect.top,
			center: {
				get x(){ return currentPosition.left + elemWidth / 2 },
				get y(){ return currentPosition.top + elemHeight / 2 } 
			}

		};

        // Фиксируем стартовый индекс элемента в списке
        let startIndex = Array.from( listNode.children ).indexOf( dragElem );
        let hasMoved = false;


        // 1. СОЗДАЕМ ПЛЕЙСХОЛДЕР (ПРИЗРАК)
        let placeholder = dragElem.cloneNode(true);
        placeholder.classList.remove("drag-element");
        placeholder.style.opacity = "0.2";
        placeholder.style.pointerEvents = "none";
        placeholder.removeAttribute("id");

		// Вставляем призрака на исходное место оригинального элемента
		dragElem.before( placeholder );


		// 2. АКТИВАЦИЯ POPOVER API: Переносим элемент на Top Layer аппаратно без изменения DOM-дерева компонента
        dragElem.setAttribute( "popover", "manual" );
        dragElem.classList.add( "drag-element" );

        dragElem.style.width = `${elemWidth}px`;
        dragElem.style.height = `${elemHeight}px`;
        dragElem.style.margin = "0"; // Сбрасываем браузерный margin: auto

        dragElem.showPopover();

        // 3. ДОБАВЛЯЕМ КОРЗИНУ ДЛЯ УДАЛЕНИЯ

		let trashNode = null;
		let isOverTrash = false;

		if( options.useTrash ){

			trashNode = document.createElement( 'div' );
			trashNode.setAttribute( 'popover', 'manual' );
			trashNode.className = 'drag-trash';

			trashNode.innerHTML = `
				<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
				</svg>
			`;

			listNode.before( trashNode );

			trashNode.showPopover();

		}

		updatePosition(e.clientX, e.clientY);

        // Генерируем стартовое событие на корневом списке
        emit( dragElem, 'dragin', { listNode, dragElem, startIndex } );

        // Намертво привязываем указатель на уровне ядра браузера
        dragBtn.setPointerCapture( e.pointerId );

        let { signal } = eventControl;

        dragBtn.addEventListener( "pointermove", onPointerMove, { passive: false, signal } );
        dragBtn.addEventListener( "pointerup", onPointerUp, { signal } );
        dragBtn.addEventListener( "pointercancel", onPointerUp, { signal } );

		// Это нужно чтобы не сработал скрол страницы на мобилке
		window.addEventListener( 'touchmove', onTouchMove, { passive: false, signal } );

		// Это нужно чтобы в момент перемещения не вызывалось контекстное меню
		dragBtn.addEventListener( "contextmenu", e => e.preventDefault(), { signal } );

		// Cрабатывает, когда элемент теряет «захват» указателя (мыши, тачскрина или стилуса)
		dragBtn.addEventListener( "lostpointercapture", onPointerUp, { signal } );

		let debouncedSort = debouncedExecution( sort );

        function onPointerMove( e ){

			e.stopPropagation();

			e.preventDefault();

            updatePosition( e.clientX, e.clientY );

			hasMoved = true;

            if( config.sorting ) debouncedSort( e.clientX, e.clientY );

        }

		function onPointerUp( e ){

			try { dragBtn.releasePointerCapture( e.pointerId ) } catch (err) {}

			let { x: centerX, y: centerY } = currentPosition.center;


            let approvedDelete = ( trashNode && isOverTrash );

			if( trashNode ){

				trashNode.hidePopover();
				trashNode.remove(); 

			}

			// Проверяем выкидывание за рамки списка с учетом дельты admittanceDispose
            let isOutside =
				centerX < listRect.left - config.admittanceDispose ||  //e.clientX < listRect.left - config.admittanceDispose || 
                centerX > listRect.right + config.admittanceDispose || //e.clientX > listRect.right + config.admittanceDispose ||
                centerY < listRect.top - config.admittanceDispose ||   //e.clientY < listRect.top - config.admittanceDispose ||
                centerY > listRect.bottom + config.admittanceDispose;  //e.clientY > listRect.bottom + config.admittanceDispose;

            // Деактивируем поповер и убираем атрибуты верхнего слоя

            dragElem.hidePopover();
            dragElem.removeAttribute("popover");

			// Зачищаем инлайн-стили перетаскивания
			listNode.style.anchorName = "";

            dragElem.classList.remove("drag-element");
            dragElem.style.width = "";
            dragElem.style.height = "";
            dragElem.style.margin = "";
            dragElem.style.transform = "";


			if( approvedDelete ) {

				placeholder.remove();

				// ПЕРЕМЕСТИЛИ НА КОРЗИНУ
				
				emit( dragElem, 'dragdelete', { listNode, dragElem, startIndex } );

				eventControl.abort();

				return; 

			}


			placeholder.before( dragElem ); // Перемещаем элемент на место
			placeholder.remove();

			// Вычисляем финальный индекс плейсхолдера в списке
            let stopIndex = Array.from( listNode.children ).indexOf( dragElem );

            // Триггерим обязательное событие окончания перетаскивания
            emit( dragElem, 'dragend', { listNode, dragElem, startIndex, stopIndex} );

            if( !config.sorting && isOutside && hasMoved ){

                // ВЫБРОСИЛИ ЗА ПРЕДЕЛЫ
                emit( dragElem, 'dragout', { listNode, dragElem, startIndex, stopIndex } );

            } else {

                // ПЕРЕМЕСТИЛИ
                if( config.sorting && startIndex !== stopIndex ){

					emit( dragElem, 'drag', { listNode, dragElem, startIndex, stopIndex } );

                }

            }

			eventControl.abort();

		}

		function onTouchMove( e ){

			e?.preventDefault?.();

		}

        function updatePosition( clientX, clientY ){

			let targetLeft = clientX - clickOffsetX;
            let targetTop = clientY - clickOffsetY;

            // Применяем лимиты адмитансов относительно краев контейнера
            let minX = listRect.left - config.admittance.left;
            let maxX = listRect.right - elemWidth + config.admittance.right;
            targetLeft = Math.max(minX, Math.min(maxX, targetLeft));

            let minY = listRect.top - config.admittance.top;
            let maxY = listRect.bottom - elemHeight + config.admittance.bottom;
            targetTop = Math.max(minY, Math.min(maxY, targetTop));

			currentPosition.left = targetLeft;
			currentPosition.top = targetTop;

            dragElem.style.transform = `translate3d(${targetLeft}px, ${targetTop}px, 0px)`;

			if( trashNode ){

				let currentListRect = listNode.getBoundingClientRect();

				let top = Math.max(16, currentListRect.top); 

				trashNode.style.setProperty( '--list-top', `${top}px` );

			};

        }

        function sort( clientX, clientY ){

			let currentPE = dragElem.style.pointerEvents;

			dragElem.style.pointerEvents = "none";

			///////////////////////////////////////////////////////////////
			// Проверка на столкновение с корзиной

			let pointerX = clientX ?? currentPosition.center.x;
			let pointerY = clientY ?? currentPosition.center.y;

			let targetUnderPointer = document.elementFromPoint( pointerX, pointerY );

			if( trashNode && ( targetUnderPointer === trashNode || trashNode.contains( targetUnderPointer ) ) ) {

				if( !isOverTrash ) {

					isOverTrash = true;

					trashNode.classList.add( 'active' );

				}

				dragElem.style.pointerEvents = currentPE;

				return; // Блокируем сортировку списка, пока мы в зоне удаления

			} else

			if( isOverTrash ){

				isOverTrash = false;

				trashNode.classList.remove( 'active' );

			}

			///////////////////////////////////////////////////////////////
			// Ищем элемент под геометрическим центром летящей плашки

			let { x: centerX, y: centerY } = currentPosition.center;

            let targetUnderCenter = document.elementFromPoint( centerX, centerY );

			dragElem.style.pointerEvents = currentPE;

            if( !targetUnderCenter ) return;

            // Поднимаемся вверх по дереву, пока не найдем элемент, чей родитель — наш список
            let targetItem = targetUnderCenter;

            while( targetItem && targetItem.parentElement !== listNode){

                targetItem = targetItem.parentElement;

			}

            // Если ушли в корень документа, или это сам список, или наш плейсхолдер — выходим
            if (!targetItem || targetItem === listNode || targetItem === placeholder) return;

            let targetRect = targetItem.getBoundingClientRect();

            // Универсальная формула определения половины элемента
            let isAfter = centerY > targetRect.top + targetRect.height / 2 || 
				(centerY >= targetRect.top && centerX > targetRect.left + targetRect.width / 2);

            let nextSibling = isAfter ? targetItem.nextElementSibling : targetItem;

            if( placeholder.nextElementSibling === nextSibling || ( isAfter && placeholder === targetItem ) ){
                return;
            }

			// Переставляем прозрачный призрак на новую позицию в DOM
			if( nextSibling ){

				nextSibling.before( placeholder ); 

			} else {

				targetItem.after( placeholder );

			}

        }

        return { signal };

    },

    /**
     * Запускает плавное перетаскивание области скролла (drag-to-scroll) «на лету».
     * @param {PointerEvent} e - Исходное событие pointerdown из внешнего обработчика
     * @param {HTMLElement} scrollContainer - Элемент с overflow (который скроллим)
     * @param {Object} options - Настройки (скорость, проверка клика по нодам)
     */
    startScroll( e, elemNode, options = {} ){

        if( !e || e.button !== 0 || !elemNode ) return {};

        let eventControl = options.eventControl || new AbortController();

        let { signal } = eventControl;

		let { pointerId } = e;

        let isDragging = false;

        let speed = options.speed ?? 1; // Коэффициент скорости скролла

        //;

        let startX = e.clientX;
        let startY = e.clientY;
        let scrollLeft = elemNode.scrollLeft;
        let scrollTop = elemNode.scrollTop;

        elemNode.addEventListener( "pointermove", onPointerMove, { passive: false, signal });
        elemNode.addEventListener( "pointerup", onPointerUp, { signal });
        elemNode.addEventListener( "pointercancel", onPointerUp, { signal });
        elemNode.addEventListener( "lostpointercapture", onPointerUp, { signal });

        elemNode.addEventListener( "contextmenu", e => e.preventDefault(), { signal } );

        function onPointerMove( e ){

			if( !isDragging ){

				isDragging = true;

				elemNode.style.cursor = 'grabbing';

				elemNode.setPointerCapture( pointerId );

			}

            e.stopPropagation();
            e.preventDefault();

            let dx = (e.clientX - startX) * speed;
            let dy = (e.clientY - startY) * speed;

            elemNode.scrollLeft = scrollLeft - dx;
            elemNode.scrollTop = scrollTop - dy;

        }

        function onPointerUp( e ){

            isDragging = false;

            elemNode.style.cursor = 'default';

            try { 

				elemNode.releasePointerCapture( e.pointerId );

            } catch (err) {}

            eventControl.abort();

        }

        return { signal };

    },

	/**
     * Универсальный диспетчер нажатий ( singlepress, doublepress, longpress ).
     * @param {PointerEvent} e - Исходное событие pointerdown из делегирования
     * @param {HTMLElement} pressElem - Элемент, на котором ловим нажатия
     * @param {Object} options - Настройки задержек ( doubleDelay, longDelay )
     * @returns {Object} { signal } для подписки на кастомные события
     */
    press( e, pressElem, options = {} ){

		if( !e || e.button !== 0 || !pressElem ) return {};

        let doubleDelay = options.doubleDelay ?? 150;
        let longDelay = options.longDelay ?? 400;
		let moveDelta = options.moveDelta ??  5;


        let eventControl = new AbortController();

		let { signal } = eventControl;


        let start = {
			x: e.clientX,
			y: e.clientY
		};

		let isLongPress = false;
		let isDoubleTarget = false;

        let prevState = pressStates.get( pressElem );

		if( prevState ){

			isDoubleTarget = true;

			let { singleTimerId, eventControl } = prevState;

			clearTimeout( singleTimerId );

			eventControl?.abort?.();

			pressStates.delete( pressElem );

			document.addEventListener( 'click', suppressEvent, { capture: true, once: true });

        }

        let longTimerId = setTimeout(() => {

            // -- 2026-11-14 тут это вероятно уже не рабоатет
			//e.preventDefault();
            //e.stopPropagation();
			// -- 2026-11-14

            isLongPress = true;

			window.addEventListener( 'contextmenu', suppressEvent, { capture: true, once: true } ); // Глушим системное контекстное меню на мобилках при долгом тапе

            emit( pressElem, 'longpress', { originalEvent: e } );

			// --2026-11-15 Попытка номер 2. На десктопе работало, не срабатывало на мобилках. 
			//	// ++ 2026-10-14
			//	// Был косяк, долгий пасс на лабеле с чеком, при нажатии и отпускании, срабатывал longpress
			//	// А затем сразу же срабатывал родной клик по лабелу, если курсор небыл перемещен
			//	// Это попытка перехватить эту досаду.
			//	// На следующий pointerup глушим возможный клик, а через микротаск чистим хвосты
			//	window.addEventListener( 'pointerup', () => {
			//
			//		document.addEventListener( 'click', suppressEvent, { capture: true, once: true } );
			//
			//		core.queueMacrotask( () => document.removeEventListener( 'click', suppressEvent, { capture: true } ) );
			//
			//		//setTimeout( () => document.removeEventListener( 'click', suppressEvent, { capture: true } ), 0 );
			//
			//	}, { once: true, capture: true } );
			//	// ++ 2026-10-14
			// --2026-11-15

			// ++2026-11-15
            // 2. Ждём отпускания пальца/кнопки (и pointerup, и pointercancel)
            let onRelease = () => {

                // Глушим ВСЕ клики (без once: true!), т.к. <label> генерирует 2 клика: по себе и по <input>
                document.addEventListener( 'click', suppressEvent, { capture: true } );

                core.queueMacrotask( () => {
                    document.removeEventListener( 'click', suppressEvent, { capture: true } );
                    window.removeEventListener( 'contextmenu', suppressEvent, { capture: true } );
                }, 50 );

            };

            window.addEventListener( 'pointerup', onRelease, { once: true, capture: true } );
            window.addEventListener( 'pointercancel', onRelease, { once: true, capture: true } );

			// ++2026-11-15

            cancel();

        }, longDelay);


        function cancel(){

			clearTimeout( longTimerId );

			eventControl.abort();

			pressStates.delete( pressElem );

        }

		function checkMovement( e ){

            if( Math.abs( e.clientX - start.x ) > moveDelta ||
				Math.abs( e.clientY - start.y ) > moveDelta ){

				cancel();

            }

        }

		function suppressEvent( e ){

			e.preventDefault();
			e.stopPropagation();

		}

        document.addEventListener( 'click', suppressEvent, { signal, capture: true, once: true });

        pressElem.addEventListener( "pointerup", () => {

			pressElem.removeEventListener( 'pointermove', checkMovement );

			clearTimeout( longTimerId );

            if( isLongPress ) return;

            if( isDoubleTarget ){

                emit( pressElem, 'doublepress', { originalEvent: e });

				cancel();

			} else {

				let singleTimerId = setTimeout( () => {

                    emit( pressElem, 'singlepress', { originalEvent: e } );

					cancel();

                }, doubleDelay);

				let state = { eventControl, singleTimerId };

				pressStates.set( pressElem, state );

            }

        }, { signal, once: true });

        pressElem.addEventListener( "pointercancel", cancel, { signal, once: true } );

		pressElem.addEventListener( "pointermove", checkMovement, { signal } );

        pressElem.addEventListener( 'selectstart', selectEvent => {

			selectEvent.preventDefault();

        }, { signal });

        return { signal };

    },

    /**
     * Распознаёт быстрый смахивающий жест (swipeleft, swiperight, swipeup, swipedown).
     * @param {PointerEvent} e - Исходное событие pointerdown
     * @param {HTMLElement} swipeElem - Элемент, на котором ловим свайп
     * @param {Object} options - Настройки (threshold, maxTime, axis)
     * @returns {Object} { signal }
     */
    swipe( e, swipeElem, options = {} ){

        if( !e || e.button !== 0 || !swipeElem ) return {};

        let threshold = options.threshold ?? 45; // Мин. дистанция в пикселях
        let maxTime   = options.maxTime ?? 350;  // Макс. время жеста в мс
        let axis      = options.axis ?? 'x';     // 'x' (горизонталь), 'y' (вертикаль) или 'all'

        let eventControl = new AbortController();
        let { signal } = eventControl;

        let startX = e.clientX;
        let startY = e.clientY;
        let startTime = performance.now();

        let cancel = () => eventControl.abort();

        swipeElem.addEventListener( 'pointerup', upEvent => {

            let dt = performance.now() - startTime;
            let dx = upEvent.clientX - startX;
            let dy = upEvent.clientY - startY;

            let absX = Math.abs( dx );
            let absY = Math.abs( dy );

            // Проверяем, что жест уложился во время и порог дистанции
            if( dt <= maxTime ){

                let direction = null;

                if( ( axis === 'x' || axis === 'all' ) && absX >= threshold && absX > absY * 1.5 ){
                    direction = dx > 0 ? 'right' : 'left';
                } else if( ( axis === 'y' || axis === 'all' ) && absY >= threshold && absY > absX * 1.5 ){
                    direction = dy > 0 ? 'down' : 'up';
                }

                if( direction ){

                    // Глушим возможный клик, если свайпнули по label или кнопке
                    document.addEventListener( 'click', clickEvent => {
                        clickEvent.preventDefault();
                        clickEvent.stopPropagation();
                    }, { capture: true, once: true } );

                    core.queueMacrotask( () => {
                        // страховка, если click не сработал
                    });

                    let detail = { direction, dx, dy, dt, originalEvent: upEvent };

                    emit( swipeElem, 'swipe', detail );
                    emit( swipeElem, `swipe${direction}`, detail ); // swipeleft / swiperight

                }

            }

            cancel();

        }, { signal, once: true } );

        swipeElem.addEventListener( 'pointercancel', cancel, { signal, once: true } );

        return { signal };

    },



	/**
	 * Создаёт стандартный DOM-элемент ручки ресайза [data-area="resizer"].
	 * @param {Object} options - { side?: 'right' | 'left', edge?: 'flush', title?: string }
	 * @returns {HTMLElement}
	 */
	createResizer( options = {} ){

		let resizer = document.createElement( 'div' );

		resizer.dataset.area = 'resizer';
		resizer.title = options.title ?? 'Потяните для изменения ширины (двойной клик — сброс)';

		if( options.side ) resizer.dataset.side = options.side;
		if( options.edge ) resizer.dataset.edge = options.edge;

		return resizer;

	},

	/**
	 * Запускает процесс изменения размера по горизонтали/вертикали с rAF и pointerCapture.
	 * @param {PointerEvent} e - Исходное событие pointerdown
	 * @param {HTMLElement} resizer - Ручка ресайза
	 * @param {Object} callbacks - { onMove?: ({ deltaX, deltaY, event }) => void, onEnd?: ({ deltaX, deltaY, event }) => void }
	 * @returns {Object} { signal }
	 */
	startResize( e, resizer, callbacks = {} ){

		if( !e || e.button !== 0 || !resizer ) return {};

		let { onMove, onEnd } = callbacks;

		let startX = e.clientX;
		let startY = e.clientY;
		let rafId = null;

		let eventControl = new AbortController();
		let { signal } = eventControl;

		resizer.classList.add( 'is-resizing' );
		resizer.setPointerCapture( e.pointerId );

		let buildDetail = event => ({
			deltaX: event.clientX - startX,
			deltaY: event.clientY - startY,
			event
		});

		let handleMove = moveEvent => {

			if( rafId ) cancelAnimationFrame( rafId );

			rafId = requestAnimationFrame( () => {

				rafId = null;
				onMove?.( buildDetail( moveEvent ) );

			});

		};

		let handleUp = upEvent => {

			if( rafId ) cancelAnimationFrame( rafId );

			onMove?.( buildDetail( upEvent ) );
			onEnd?.( buildDetail( upEvent ) );

			resizer.classList.remove( 'is-resizing' );

			try { resizer.releasePointerCapture( upEvent.pointerId ); } catch {}

			eventControl.abort();

		};

		resizer.addEventListener( 'pointermove', handleMove, { signal } );
		resizer.addEventListener( 'pointerup', handleUp, { signal } );
		resizer.addEventListener( 'pointercancel', handleUp, { signal } );
		resizer.addEventListener( 'contextmenu', ev => ev.preventDefault(), { signal } );

		return { signal };

	},

};


bobber.eventHandlerTypes.register( "pointerdown", e => { // singlepress, doublepress, longpress

	let { currentTarget, target } = e;

	let element = target.closest( 'button, [data-area], [data-entity]' );

	if( !element || !currentTarget.contains( element ) ) return;

	let elem, name;

	if( element.matches( 'button' ) ){

		elem = 'button';

		name = element?.name || element?.dataset.role;

	} else

	if( element.matches( '[data-area]' ) ){

		elem = 'area';

		name = element?.dataset?.area;

	} else 

	if( element.matches( '[data-entity]' ) ){

		elem = 'entity';

		name = element?.dataset?.entity;

	}


	//console.log( ' [ EventHandlers.addListenerType ] ', { elem, type: 'longpress, singlepress, doublepress', name } );

	if( name ){

		let { handlers } = EventHandlers.getNodeHandlers( currentTarget );

		let hasLong   = handlers.has( `${elem}:longpress[${name}]` );
		let hasSingle = handlers.has( `${elem}:singlepress[${name}]` );
		let hasDouble = handlers.has( `${elem}:doublepress[${name}]` );

		if( hasSingle || hasDouble || hasLong ){

			let { signal } = pointerHelper.press( e, element );

			if( signal ){

				if( hasLong ) element.addEventListener( 'longpress', ce => {

					return EventHandlers.triggerNodeHandlers( currentTarget, `${elem}:longpress[${name}]`, element, ce, e )

				}, { signal } );

				if( hasSingle ) element.addEventListener( 'singlepress', ce => {

					return EventHandlers.triggerNodeHandlers( currentTarget, `${elem}:singlepress[${name}]`, element, ce, e );

				}, { signal } );

				if( hasDouble ) element.addEventListener( 'doublepress', ce => {

					return EventHandlers.triggerNodeHandlers( currentTarget, `${elem}:doublepress[${name}]`, element, ce, e );

				}, { signal } );

			}

		}


		let hasSwipeLeft  = handlers.has( `${elem}:swipeleft[${name}]` );
		let hasSwipeRight = handlers.has( `${elem}:swiperight[${name}]` );
		let hasSwipe      = handlers.has( `${elem}:swipe[${name}]` );

		if( hasSwipeLeft || hasSwipeRight || hasSwipe ){

			/* Элементу у которого перехватывается swipe нужно установить стили
				user-select: none;
				touch-action: pan-y;
			*/

			let { signal } = pointerHelper.swipe( e, element );

			if( hasSwipeLeft ) element.addEventListener( 'swipeleft', ce => {

				return EventHandlers.triggerNodeHandlers( currentTarget, `${elem}:swipeleft[${name}]`, element, ce, e )

			}, { signal } );

			if( hasSwipeRight ) element.addEventListener( 'swiperight', ce => {

				return EventHandlers.triggerNodeHandlers( currentTarget, `${elem}:swiperight[${name}]`, element, ce, e );

			}, { signal } );

			if( hasSwipe ) element.addEventListener( 'swipe', ce => {

				return EventHandlers.triggerNodeHandlers( currentTarget, `${elem}:swipe[${name}]`, element, ce, e );

			}, { signal } );

		}

	}

});


export default pointerHelper;


/* Описание, Примеры, Examples

	/////////////////////////////////////////////////////////////
	// startScroll
	/////////////////////////////////////////////////////////////

	graphLi.addEventListener( 'pointerdown', e => {

		pointerHelper.startScroll(e, graphLi, { speed: 1 } );

	}, { signal } );


	/////////////////////////////////////////////////////////////
	// startDrag
	/////////////////////////////////////////////////////////////
	
	// 1. При подписке в eventHandlers
	
	// Перетаскивание за кнопку
	handlers.button( 'move', 'pointerdown', ( button, ctx ) => {

		// При рендере кнопку нужно привязать к инстансу, владельцу хендлера
		if( bobber.elementInstances.get( button ) !== this ) return;

		this.dragItemNode( button, ctx );

	}, this, scopeNameClass );

	// Перетаскивание при долгом нажатии на саму плашку 
	handlers.entity( 'entityName', 'longpress', ( entity, ctx ) => {

		this.dragItemNode( entity, ctx );

	}, this, scopeNameClass );

	dragItemNode( button, ctx ){

		let e = ctx.originalEvent; e = e.type == 'longpress' ? e.detail.originalEvent : e;

		let itemNode = button.closest( this.datasetArea.item ); if( !itemNode ) return;

		let { item } = bobber.nodeContexter.get( itemNode ); if( !item ) return;


		let { signal } = pointerHelper.startDrag( e, itemNode, button );

		if( signal ){

			itemNode.addEventListener( 'drag', e => {

				let { startIndex, stopIndex } = e.detail;

				let list = getItemList();

				let [ moveRow ] = list.splice( startIndex, 1 );

				list.splice( stopIndex, 0, moveRow );

			}, { signal } );

		}

	}


	// 2. Подписка элемента напрямую через листенер

	container.addEventListener( 'pointerdown', e => {

		let element = e.target.closest( 'button' );

		let name = element?.dataset?.role;

		if( name != 'move' ) return;

		let itemNode = element.closest( '.item-node' );

		let { signal } = pointerHelper.startDrag( e, itemNode, element );

		if( signal ){

			itemNode.addEventListener( 'drag', e => {

				let { startIndex, stopIndex } = e.detail;

				let rowsData = ctr.getData();

				let [ moveRow ] = rowsData.splice( startIndex, 1 );

				rowsData.splice( stopIndex, 0, moveRow );

			}, { signal } );

		}

	}, { signal: pointerdownSignal } );


	/////////////////////////////////////////////////////////////
	// swipe
	/////////////////////////////////////////////////////////////
	!!! Элементу у которого перехватывается swipe нужно установить стили
	!!!		user-select: none;
	!!!		touch-action: pan-y;
	/////////////////////////////////////////////////////////////
	
	handlers.area( 'project-title', 'swipe', ( area, ctx ) => {

		let { direction } = ctx.originalEvent.detail;

		let { node, project } = this.getDataProjectRow( area ) ?? {};

		if( project ){

			if( direction === "right" ){

				this.toggleOpenCollapsTodo( project, true );

			} else 

			if( direction === "right" ){

				this.toggleOpenCollapsTodo( project, false );

			}

		}

		//console.log( '[ project-title ]', { area, ctx } );

	}, this, scopeNameClass );


	/////////////////////////////////////////////////////////////
	// startResize / createResizer
	/////////////////////////////////////////////////////////////

	let resizer = pointerHelper.createResizer({ side: 'right' }); // или { edge: 'flush' }
	container.append( resizer );

	resizer.addEventListener( 'pointerdown', e => {

		if( e.button !== 0 ) return;
		e.preventDefault();
		e.stopPropagation();

		pointerHelper.press( e, resizer );
		pointerHelper.startResize( e, resizer, {
			onMove: ({ deltaX, deltaY }) => { `обновление размеров` },
			onEnd: () => { `сохранение в uiLocalStateManager` }
		});

	}, { signal } );

	resizer.addEventListener( 'doublepress', () => { ` сброс размеров ` }, { signal } );


*/