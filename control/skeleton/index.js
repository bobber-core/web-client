
// import { Skeleton } from '/lib/bobber/control/skeleton/index.js';


import bobber from '/lib/bobber/bobber.js';

import controlCore from '/lib/bobber/control/controlCore.js';

import { BaseControl } from '/lib/bobber/control/atoms/baseControl/index.js';


"use strict";


let scopeNameClass = 'Skeleton';

class Skeleton extends BaseControl{

	#realControlPromise = null;
	#resolveRealControl = null;

	constructor( prop, opts, parent ){

		super(prop, opts, parent);


		prop[ 'layout' ] ??= 'stacked'; // inline ( легенда слева ), stacked ( легенда сверху ), adaptive ( на мобиле сверху, на десктопе слева )

		prop[ 'showLegend' ] ??= Boolean( prop?.title ); // Отображать легенду


		//// Создаём промис ожидания подмены на реальный контрол
        this.#realControlPromise = new Promise( resolve => {

			this.#resolveRealControl = resolve;

		});


    }

    initWaitGateRegistry(){

		// Не вызываем super: у скелетона нет своих транзакций,
        // ему нужен только прокси-мост до готовности реального контрола

        this.wait = {

            controlReady: {
                getWhenReady: () => this.#realControlPromise,
                callWhenReady: ( callback ) => {
                    this.#realControlPromise.then( callback );
                }
            },
            clearAll(){} // На случай прямого вызова снаружи
        };

    }

	buildContainerNodes(){

		if( this.container) return this.container;

		let { prop } = this;

		let { name, title, showLegend, className, layout } = prop;


        // container //

		let container = this.container = controlCore.buildControlContainer( prop, 'div', this );

		if( className ) container.classList.add( ...className.trim().split( /\s+/ ) );


        if( layout ) container.setAttribute( 'data-layout', layout );


        // title //

		if( showLegend ){

			let legendNode = controlCore.buildControlArea( 'legend', 'div' );

            legendNode.innerHTML = `<label>${title}:</label>`;

			container.append( legendNode );

		}


		// control body //

        let bodyNode = controlCore.buildControlArea( 'body', 'div' );


		// field group //

        let fieldGroupNode = controlCore.buildControlArea( 'field-group', 'div' );

		fieldGroupNode.classList.add( 'is-loading' );


		// skeleton //

		let skeletonNode = document.createElement( 'div' );

		skeletonNode.setAttribute( 'data-area', 'skeleton' );

		fieldGroupNode.append( skeletonNode );


		// field //

		let fieldNode = controlCore.buildControlArea( 'field', 'div' );

		// label //

		let labelNode = document.createElement( 'label' );


		fieldNode.append( labelNode );

		fieldGroupNode.append( fieldNode );



        bodyNode.append( fieldGroupNode );

        container.append( bodyNode );


		return container;

	}

    getContainer(){

		let container = this.buildContainerNodes();

		return container;

    }

    replaceWith( ControlClass ){

		if( !ControlClass ) return;
		
		// <<++ 2026-11-30 докидывал когда делал композит контрол
		// Если скелетон уже был размонтирован (например, композит закрыли до окончания загрузки)
		if( !this.container || !this.container.isConnected ){

			this.#resolveRealControl?.( null );
			this.#resolveRealControl = null;
			return;

		}
		// ++>> 2026-11-30

		let { prop, opts, parentControl } = this;

		let control = new ControlClass( prop, opts, parentControl );

		let container = control.getContainer();

		this.container.after( container );


        // Подмена в списке контролов родителя
        let { controlsList } = parentControl ?? {};

        if( controlsList ){

            let index = controlsList.indexOf( this );

            if( index !== -1 ) controlsList[ index ] = control;

        }

        // Передаём эстафету: резолвим промис скелетона промисом готовности реального контрола
        this.#resolveRealControl?.( control.wait.controlReady.getWhenReady() );

        this.#resolveRealControl = null;


        this.container.remove();

		this.disconnect();

	}

}


//console.log( '[ Skeleton:: Инициализация модуля ]' );

bobber.controls.register( 'skeleton', Skeleton );

export { Skeleton };
