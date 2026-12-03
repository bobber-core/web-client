
// import nodeAnimate from '/lib/bobber/utils/nodeAnimate.js';

"use strict";

let nodeAnimate = {

	heightCollapse( node, handlers = {} ){ // Уменьшение размера и прозрачности по высоте

		let animation = node.animate([
				{ opacity: 1, height: `${node.offsetHeight}px`, marginBottom: '8px', transform: 'scale(1)' },
				{ opacity: 0, height: '0px', marginBottom: '0px', paddingBefore: '0px', paddingAfter: '0px', transform: 'scale(0.9)' }
			], {
				duration: 250,      // Время анимации в мс
				easing: 'ease-out'  // Плавное замедление к концу
		});

		if( handlers.onFinish ){

			animation.onfinish = () => {

				handlers.onFinish();

			};

		}

	}

};

export default nodeAnimate;