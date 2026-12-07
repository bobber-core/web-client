
// import { SelectionPopover } from '/lib/bobber/control/selectionPopover/index.js';

import core from '/lib/bobber/utils/core.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import cryptoHelper from '/lib/bobber/utils/cryptoHelper.js';


import sheet from './index.css' with { type: 'css' };

document.adoptedStyleSheets = [ ...document.adoptedStyleSheets, sheet ];


"use strict";


class SelectionPopover{

	eventControl = null;

	anchorName = `--anchor-${cryptoHelper.randomUUID()}`;


	buildContainerNode(){

		let container = this.container = controlCore.buildControlArea( 'selection-popover', 'div' );


		if( this.eventControl ) this.eventControl.abort();

		this.eventControl = new AbortController();

		let { signal } = this.eventControl;


		{ // popover

			container.setAttribute( 'popover', 'manual' ); // ++ 2026-60-11

			container.style.positionAnchor = this.anchorName; // ++ 2026-60-11

			{ // Отслеживание позиции открытия и изменение позиции при скроле / появлении клавиатуры

				container.addEventListener( 'toggle', e => {

					if( e.newState === 'open' ){

						requestAnimationFrame( () => setflipped( container ) );

					}

				}, { signal } );

				// <<++ 2026-12-07 -> При добавлении клавиатуры на мобилке
				let updateGeometry = () => setflipped( container );

				if( window.visualViewport ){

					window.visualViewport.addEventListener( 'resize', updateGeometry, { signal } );
					window.visualViewport.addEventListener( 'scroll', updateGeometry, { signal } );

				}
				// ++>> 2026-12-07

				let flipObserver = this.flipObserver = new IntersectionObserver( entries => {

					entries.forEach( entry => {

						setflipped( entry.target );

					});

				}, {

					// Указываем родителем сам документ или область видимости, 
					// но реагируем на ЛЮБЫЕ изменения геометрии (малейший сдвиг на 1 пиксель)
					root: null, 
					threshold: [0, 0.1, 0.9, 1] 

				});

				flipObserver.observe( container ); // Запускаем отслеживание в момент создания

				function setflipped( node ){

					if( !node ) return;

					let boundRectNode = node?.getBoundingClientRect?.();

					let anchorElem = node.popoverTargetElement || node.parentElement;

					let boundRectParent = anchorElem?.getBoundingClientRect?.();

					if( boundRectNode && boundRectParent && boundRectNode.height > 0 ){

						// <<++ 2026-12-07 -> При добавлении клавиатуры на мобилке 
						let vpHeight = window.visualViewport?.height ?? window.innerHeight;
						let vpTop = window.visualViewport?.offsetTop ?? 0;
						// ++>> 2026-12-07

						let isFlipped = boundRectNode.top < boundRectParent.top;

						// <<-+ 2026-12-07 -> При добавлении клавиатуры на мобилке 
						// --// На случай первого рендера, если браузер выкинул его вверх из-за нехватки места снизу
						// --if( !isFlipped && ( boundRectParent.bottom + boundRectNode.height > window.innerHeight )){

						// --	// Если снизу места меньше, чем сверху — переворачиваем вверх
						// --	let spaceBelow = window.innerHeight - boundRectParent.bottom;

						// На случай первого рендера или появления клавиатуры, если снизу не хватает места
						if( !isFlipped && ( boundRectParent.bottom + boundRectNode.height > vpHeight ) ){

							// Если снизу места меньше, чем сверху — переворачиваем вверх
							let spaceBelow = vpHeight - boundRectParent.bottom;
						// -+>> 2026-12-07
							let spaceAbove = boundRectParent.top;
							if( spaceAbove > spaceBelow ) isFlipped = true;

						}

						node.classList.toggle( 'is-flipped-block', isFlipped );

						// 2. Вычисляем доступную высоту до края экрана с отступом в 15px
						let maxHeight = 0;
						let padding = 15;

						if (isFlipped) {

							// <<-+ 2026-12-07
							// --// Свободное место от верха инпута до верхнего края экрана
							// --maxHeight = boundRectParent.top - padding; 

							// Свободное место от верха инпута до верхнего края видимого экрана
							maxHeight = boundRectParent.top - vpTop - padding;
							// -+>> 2026-12-07

						} else {

							// <<-+ 2026-12-07
							// --// Свободное место от низа инпута до нижнего края экрана
							// --maxHeight = window.innerHeight - boundRectParent.bottom - padding;

							// Свободное место от низа инпута до нижнего края видимого экрана (или верха клавиатуры)
							maxHeight = vpHeight - boundRectParent.bottom - padding;
							// -+>> 2026-12-07

						}

						// Защита от отрицательных значений
						if( maxHeight < 50 ) maxHeight = 50; 

						// Передаем точное количество доступных пикселей в CSS-переменную на контейнер поповера
						node.style.setProperty( '--p-max-height', `${maxHeight}px` );

					}

				}

			}

		}


		return container;

	}

	getContainer( parentNode ){ // Возвращет дом элемент формы выбора, если её нет то создаёт

		let container = parentNode.querySelector( '[data-area="selection-popover"]' );

		if( !container ){

			container = this.buildContainerNode();

			parentNode.style.anchorName = this.anchorName;

			parentNode.append( container );

		}

		core.queueMacrotask( () => {

			if( container?.isConnected ){

				if( !this.isOpen() ){

					this.show();

				}

			}

		});

		return container;

	}

	removeContainer(){ // Удаляет лист выбора

		if( this.container?.isConnected ){

			this.container.hidePopover?.();

		}

		this.container?.remove();

		this.container = null;


		this.flipObserver?.disconnect?.();


		this.eventControl?.abort?.();

		this.eventControl = null;

     }


	isOpen(){

		return this?.container?.matches?.( ':popover-open' ) ?? false;

	}

	show(){

		this?.container?.showPopover?.();

	}

	get container(){

		return this.weakContainerRef?.deref?.() ?? null;

	}

	set container( value ){

		if( value ){

			this.weakContainerRef = new WeakRef( value );

		} else {

			this.weakContainerRef = null;

		}

	}

} 

//console.log( '[ SelectionPopover:: Инициализация модуля ]' );

export { SelectionPopover };