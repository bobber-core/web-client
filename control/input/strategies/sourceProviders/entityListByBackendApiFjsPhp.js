
// import '/lib/bobber/control/input/strategies/sourceProviders/entityListByBackendApiFjsPhp.js';


import bobber from '/lib/bobber/bobber.js';

import { SourceProviderStrategy } from './index.js';


async function postQuery( url, data = {} ) {

	try{

		let response = await fetch( url, {

			method: 'POST',

			//mode: 'cors', // <--- Кросс-доменный запрос

			headers: {
				'Content-Type': 'application/json; charset=UTF-8',
				'Accept': 'application/json'
			},

			body: JSON.stringify( data )

		});

		if( response.ok ){

			return await response.json();

		}

		else{

			throw new Error( `Ошибка HTTP: ${ response.status }` );

		}

	}

	catch( error ){

		console.error('Ошибка при выполнении запроса:', error.message, error);

		return null;

	}

}

async function getQueryResult( instance, searchStr, pagination ) {

	let { config } = instance;

	if( !config.tableName ) return [];

	let { filters } = config;

	if( filters?.items?.title ){

		filters.items.title.value = searchStr ?? '';

	}

	let postParam = {
		't': config.tableName,
		'f': filters.items,
		'p': pagination
	};

	let queryResult = await postQuery( config.queryUrl, postParam ) ?? {};

	return queryResult;

}



class EntityListByBackendApiFjsPhpSourceProviderStrategy extends SourceProviderStrategy {

	identityItemMap = {}; // Хранить кеш полученные с сервера данных

	constructor( config, control ){

		super( config, control );

		this.pageSize ??= 100;

		this.control = control;
		this.config = config;
		this.opts = config.opts ?? control.opts ?? {};

		config.queryUrl ??= '/choice_data/';

		config.valueInList ??= 'id';
		config.titleInList ??= 'performance';

		config.filters ??= {

			items: {

				title: {
					name: 'title',
					comparison: 'содержит',
					value: '',
					if_filled: true
				}

			}

		};

    }

	async getList( searchStr ){

		let { config } = this;
		
		let pagination = {

			items_page: this.pageSize,

			value: this.currentPage

		};

		let result = await getQueryResult( this, searchStr, pagination );

		config.titleInList = result?.title_in_list ?? config.titleInList;
		config.valueInList = result?.value_in_list ?? config.valueInList;

		this.allPages = Number( result?.count_list ?? 1 ); 

		return this.regListInIdentityItemMap( result?.list ?? [] );

	}

	getItemPresent( item ){

		return String( item?.[ this.config.titleInList ] ?? '' );

	}

	getItemValue( item ){

		return item?.[ this.config.valueInList ];

	}


	clearCache(){

		let currentId = this.control?.value;

		let currentItem = this.identityItemMap[ currentId ];


		this.identityItemMap  = {};

		if( currentId && currentItem ){

			this.identityItemMap [ currentId ] = currentItem;

		}

	};

	regListInIdentityItemMap( list ){ // Регистрирует элементы в identityItemMap

		list.forEach( item =>{

			this.identityItemMap[ item[ this.config.valueInList ] ] = item;

		});

		return list;

	}


	async identifyItem( id ){

		if( id === undefined || id === null || id === '' ) return {};

		let item = this.identityItemMap[ id ];

		if( !item ){

			item = { [ this.config.valueInList ]: id, [ this.config.titleInList ]: id };

		}

		return item;

	}

	async findExactMatchValue( searchStr ){

		if( !searchStr ) return null;

		let normalizeTitle = ( s ) => s.toLowerCase().trim();

		let trueSearchStr = normalizeTitle( searchStr );

		let checkTitleItem = ( title ) => {

			return trueSearchStr ===  normalizeTitle( String( title ?? '' ) );

		};

		/////////////////////////////////////////////////////////////////////////
		// Поиск в кеше
		let cachedItem = Object.values( this.identityItemMap ).find( item => checkTitleItem( item?.[ this.config.titleInList ] ) );

		if( cachedItem ) return this.getItemValue( cachedItem );

		/////////////////////////////////////////////////////////////////////////
		// Запрос на backend

		let pagination = { items_page: 1, value: 1 };

		let result = await getQueryResult( this, searchStr, pagination );

		let list = result?.list ?? [];

		if( !list.length ) return null;

		let item = list.find( item => checkTitleItem( item?.[ result?.title_in_list ?? this.config.titleInList ] ) );

		if( item ){

			this.regListInIdentityItemMap( [ item ] );

			return this.getItemValue( item );

		}

		return null;

	}

}


bobber.strategies.register( 'sourceProviders:entityListByBackendApiFjsPhp', EntityListByBackendApiFjsPhpSourceProviderStrategy );

export default EntityListByBackendApiFjsPhpSourceProviderStrategy;
