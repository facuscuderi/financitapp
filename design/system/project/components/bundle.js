/* @ds-bundle: {"format": 4, "namespace": "Financitapp", "components": [{"name": "Logo"}, {"name": "Icon"}, {"name": "Amount"}, {"name": "Stat"}, {"name": "Button"}, {"name": "TextField"}, {"name": "AmountInput"}, {"name": "Select"}, {"name": "Toggle"}, {"name": "ThemeToggle"}, {"name": "Chip"}, {"name": "Tabs"}, {"name": "Sidebar"}, {"name": "CommandMenu"}, {"name": "Table"}, {"name": "LineChart"}, {"name": "BarChart"}, {"name": "RingChart"}, {"name": "Modal"}, {"name": "Sheet"}, {"name": "Toast"}, {"name": "Panel"}, {"name": "AppShell"}]} */
(function () {
  'use strict';
  var React = window.React;
  var h = React.createElement, Fragment = React.Fragment;
  var useState = React.useState, useRef = React.useRef, useEffect = React.useEffect,
    useLayoutEffect = React.useLayoutEffect, useMemo = React.useMemo, useId = React.useId;

  var ICONS = {"add-circle": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M15 12L12 12M12 12L9 12M12 12L12 9M12 12L12 15\"/></g>", "alt-arrow-down": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M19 9L12 15L5 9\"/>", "alt-arrow-right": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M9 5L15 12L9 19\"/>", "bell": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path d=\"M18.7491 9.70957V9.00496C18.7491 5.13623 15.7274 2 12 2C8.27256 2 5.25087 5.13623 5.25087 9.00496V9.70957C5.25087 10.5552 5.00972 11.3818 4.5578 12.0854L3.45036 13.8095C2.43882 15.3843 3.21105 17.5249 4.97036 18.0229C9.57274 19.3257 14.4273 19.3257 19.0296 18.0229C20.789 17.5249 21.5612 15.3843 20.5496 13.8095L19.4422 12.0854C18.9903 11.3818 18.7491 10.5552 18.7491 9.70957Z\"/><path d=\"M7.5 19C8.15503 20.7478 9.92246 22 12 22C14.0775 22 15.845 20.7478 16.5 19\"/></g>", "bill-list": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path d=\"M7.24502 2H16.755C17.9139 2 18.4933 2 18.9606 2.16261C19.8468 2.47096 20.5425 3.18719 20.842 4.09946C21 4.58055 21 5.17705 21 6.37006V20.3742C21 21.2324 20.015 21.6878 19.3919 21.1176C19.0258 20.7826 18.4742 20.7826 18.1081 21.1176L17.625 21.5597C16.9834 22.1468 16.0166 22.1468 15.375 21.5597C14.7334 20.9726 13.7666 20.9726 13.125 21.5597C12.4834 22.1468 11.5166 22.1468 10.875 21.5597C10.2334 20.9726 9.26659 20.9726 8.625 21.5597C7.98341 22.1468 7.01659 22.1468 6.375 21.5597L5.8919 21.1176C5.52583 20.7826 4.97417 20.7826 4.6081 21.1176C3.985 21.6878 3 21.2324 3 20.3742V6.37006C3 5.17705 3 4.58055 3.15795 4.09946C3.45748 3.18719 4.15322 2.47096 5.03939 2.16261C5.50671 2 6.08614 2 7.24502 2Z\"/><path d=\"M10.5 11L17 11\"/><path d=\"M7 11H7.5\"/><path d=\"M7 7.5H7.5\"/><path d=\"M7 14.5H7.5\"/><path d=\"M10.5 7.5H17\"/><path d=\"M10.5 14.5H17\"/></g>", "calendar": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path d=\"M10 21.75H14C17.7712 21.75 19.6569 21.75 20.8284 20.5784C22 19.4069 22 17.5212 22 13.75V11.75C22 7.97876 22 6.09315 20.8284 4.92157C19.6569 3.75 17.7712 3.75 14 3.75H10C6.22876 3.75 4.34315 3.75 3.17157 4.92157C2 6.09315 2 7.97876 2 11.75V13.75C2 17.5212 2 19.4069 3.17157 20.5784C4.34315 21.75 6.22876 21.75 10 21.75Z\"/><path d=\"M2.03516 8.75H21.965\"/><path stroke-linejoin=\"round\" d=\"M17 12.75H17.0001\"/><path stroke-linejoin=\"round\" d=\"M12 12.75H12.0001\"/><path stroke-linejoin=\"round\" d=\"M7 12.75H7.0001\"/><path stroke-linejoin=\"round\" d=\"M17 16.7734H17.0001\"/><path stroke-linejoin=\"round\" d=\"M12 16.7734H12.0001\"/><path stroke-linejoin=\"round\" d=\"M7 16.7734H7.0001\"/><path d=\"M7 3.78496V2.25\"/><path d=\"M17 3.78496V2.25\"/></g>", "card": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path d=\"M10 20H14C17.7712 20 19.6569 20 20.8284 18.8284C22 17.6569 22 15.7712 22 12C22 8.22876 22 6.34315 20.8284 5.17157C19.6569 4 17.7712 4 14 4H10C6.22876 4 4.34315 4 3.17157 5.17157C2 6.34315 2 8.22876 2 12C2 15.7712 2 17.6569 3.17157 18.8284C4.34315 20 6.22876 20 10 20Z\"/><path d=\"M10 16H6\"/><path d=\"M14 16H12.5\"/><path d=\"M2 10L22 10\"/></g>", "chart-2": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path stroke-linejoin=\"round\" d=\"M3 22H21\"/><path d=\"M5 19C4.05719 19 3.58579 19 3.29289 18.7071C3 18.4142 3 17.9428 3 17V11C3 10.0572 3 9.58579 3.29289 9.29289C3.58579 9 4.05719 9 5 9C5.94281 9 6.41421 9 6.70711 9.29289C7 9.58579 7 10.0572 7 11V17C7 17.9428 7 18.4142 6.70711 18.7071C6.41421 19 5.94281 19 5 19Z\"/><path d=\"M12 19C11.0572 19 10.5858 19 10.2929 18.7071C10 18.4142 10 17.9428 10 17V7C10 6.05719 10 5.58579 10.2929 5.29289C10.5858 5 11.0572 5 12 5C12.9428 5 13.4142 5 13.7071 5.29289C14 5.58579 14 6.05719 14 7V17C14 17.9428 14 18.4142 13.7071 18.7071C13.4142 19 12.9428 19 12 19Z\"/><path d=\"M19 19C18.0572 19 17.5858 19 17.2929 18.7071C17 18.4142 17 17.9428 17 17V4C17 3.05719 17 2.58579 17.2929 2.29289C17.5858 2 18.0572 2 19 2C19.9428 2 20.4142 2 20.7071 2.29289C21 2.58579 21 3.05719 21 4V17C21 17.9428 21 18.4142 20.7071 18.7071C20.4142 19 19.9428 19 19 19Z\"/></g>", "check-circle": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path stroke-linejoin=\"round\" d=\"M8.5 12.5L10.5 14.5L15.5 9.5\"/></g>", "close-circle": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M14.5 9.50002L12 12M12 12L9.5 14.5M12 12L9.49998 9.5M12 12L14.5 14.5\"/></g>", "copy": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path d=\"M12 22H15C17.8284 22 19.2426 22 20.1213 21.1213C21 20.2426 21 18.8284 21 16V11C21 8.17157 21 6.75736 20.1213 5.87868C19.2426 5 17.8284 5 15 5H12C9.17157 5 7.75736 5 6.87868 5.87868C6 6.75736 6 8.17157 6 11V16C6 18.8284 6 20.2426 6.87868 21.1213C7.75736 22 9.17157 22 12 22Z\"/><path d=\"M6 19C4.34315 19 3 17.6569 3 16V10C3 6.22876 3 4.34315 4.17157 3.17157C5.34315 2 7.22876 2 11 2H15C16.6569 2 18 3.34315 18 5\"/></g>", "document-text": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path d=\"M11 22H13C16.7712 22 18.6569 22 19.8284 20.8284C21 19.6569 21 17.7712 21 14V10C21 6.22876 21 4.34315 19.8284 3.17157C18.6569 2 16.7712 2 13 2H11C7.22876 2 5.34315 2 4.17157 3.17157C3 4.34315 3 6.22876 3 10V14C3 17.7712 3 19.6569 4.17157 20.8284C5.34315 22 7.22876 22 11 22Z\"/><path d=\"M8 12H16\"/><path d=\"M8 8H16\"/><path d=\"M8 16H13\"/></g>", "download-minimalistic": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\"><path d=\"M3 15C3 17.8284 3 19.2426 3.87868 20.1213C4.75736 21 6.17157 21 9 21H15C17.8284 21 19.2426 21 20.1213 20.1213C21 19.2426 21 17.8284 21 15\"/><path d=\"M12 3V16M8 11.625L12 16L16 11.625\"/></g>", "filter": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\" d=\"M5 3H19C20.4142 3 21.1213 3 21.5607 3.4122C22 3.8244 22 4.48782 22 5.81466V6.50448C22 7.54232 22 8.06124 21.7404 8.49142C21.4808 8.9216 21.0065 9.18858 20.058 9.72255L17.145 11.3624C16.5085 11.7206 16.1903 11.8998 15.9625 12.0976C15.488 12.5095 15.1959 12.9935 15.0636 13.5872C15 13.8722 15 14.2058 15 14.8729V17.5424C15 19.4519 15 20.4066 14.3321 20.8244C13.6641 21.2422 12.7248 20.875 10.8462 20.1406C9.95128 19.7907 9.50385 19.6158 9.25192 19.2613C9 18.9067 9 18.452 9 17.5424L9 14.8729C9 14.2058 9 13.8722 8.93644 13.5872C8.80408 12.9935 8.51199 12.5095 8.03751 12.0976C7.80967 11.8998 7.49146 11.7206 6.85504 11.3624L3.94202 9.72255C2.99347 9.18858 2.5192 8.9216 2.2596 8.49142C2 8.06124 2 7.54232 2 6.50448V5.81466C2 4.48782 2 3.8244 2.43934 3.4122C2.87868 3 3.58579 3 5 3Z\"/>", "graph-up": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path d=\"M12 22C7.28595 22 4.92893 22 3.46447 20.5355C2 19.0711 2 16.714 2 12C2 7.28595 2 4.92893 3.46447 3.46447C4.92893 2 7.28595 2 12 2C16.714 2 19.0711 2 20.5355 3.46447C22 4.92893 22 7.28595 22 12C22 16.714 22 19.0711 20.5355 20.5355C19.0711 22 16.714 22 12 22Z\"/><path stroke-linejoin=\"round\" d=\"M7 14L9.29289 11.7071C9.68342 11.3166 10.3166 11.3166 10.7071 11.7071L12.2929 13.2929C12.6834 13.6834 13.3166 13.6834 13.7071 13.2929L17 10M14.5 10H17V12.5\"/></g>", "hamburger-menu": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path d=\"M20 7L4 7\"/><path d=\"M20 12L4 12\"/><path d=\"M20 17L4 17\"/></g>", "home-2": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path d=\"M7.88403 3.86687L5.88403 5.10813C3.98695 6.28551 3.0384 6.87421 2.5192 7.82274C2 8.77128 2 9.91549 2 12.2039V13.725C2 17.6258 2 19.5763 3.17157 20.7881C4.34315 22 6.22876 22 10 22H14C17.7712 22 19.6569 22 20.8284 20.7881C22 19.5763 22 17.6258 22 13.725V12.2039C22 9.91549 22 8.77128 21.4808 7.82274C20.9616 6.87421 20.0131 6.28551 18.116 5.10812L16.116 3.86687C14.1106 2.62229 13.1079 2 12 2C10.8921 2 9.88939 2.62229 7.88403 3.86687Z\"/><path d=\"M12 15L12 18\"/></g>", "magnifer": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><circle cx=\"11.5\" cy=\"11.5\" r=\"9.5\"/><path d=\"M18.2168 18.2178L21.9994 22.0004\"/></g>", "menu-dots": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><circle cx=\"5\" cy=\"12\" r=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/><circle cx=\"19\" cy=\"12\" r=\"2\"/></g>", "moon": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M12 22C17.5228 22 22 17.5228 22 12C22 11.5373 21.3065 11.4608 21.0672 11.8568C19.9289 13.7406 17.8615 15 15.5 15C11.9101 15 9 12.0899 9 8.5C9 6.13845 10.2594 4.07105 12.1432 2.93276C12.5392 2.69347 12.4627 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z\"/>", "pie-chart-2": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path d=\"M7.6171 3.82976C7.13344 4.04636 6.66665 4.304 6.22209 4.60105C4.65982 5.64492 3.44218 7.12861 2.72315 8.86451C2.00412 10.6004 1.81598 12.5105 2.18254 14.3534C2.5491 16.1962 3.45389 17.8889 4.78249 19.2175C6.11109 20.5461 7.80383 21.4509 9.64665 21.8175C11.4895 22.184 13.3996 21.9959 15.1355 21.2769C16.8714 20.5578 18.3551 19.3402 19.399 17.7779C19.696 17.3334 19.9536 16.8666 20.1702 16.3829C20.7846 15.011 21.0918 14.3251 20.5006 13.4125C19.9094 12.5 18.9396 12.5 17 12.5H15.5C13.6144 12.5 12.6716 12.5 12.0858 11.9142C11.5 11.3284 11.5 10.3856 11.5 8.50001V7.00001C11.5 5.06041 11.5 4.09061 10.5875 3.4994C9.67491 2.9082 8.98898 3.21539 7.6171 3.82976Z\"/><path d=\"M16.931 2.55398C18.9917 3.36579 20.6342 5.00831 21.446 7.06901C22.0533 8.61055 20.6569 10 19 10H15C14.4477 10 14 9.5523 14 9.00002V5.00002C14 3.34316 15.3895 1.94669 16.931 2.55398Z\"/></g>", "refresh": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\"><path d=\"M3.67981 13L3.67981 11.3333C3.67981 6.73096 7.4402 3 12.0789 3C15.1178 3 17.7799 4.60136 19.2545 7M2 11.3333L3.67981 13L5.35962 11.3333\"/><path d=\"M20.3139 11V12.6667C20.3139 17.269 16.5391 21 11.8827 21C8.83213 21 6.15995 19.3986 4.67969 17M22.0001 12.6667L20.3139 11L18.6277 12.6667\"/></g>", "settings": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12.0005 2C12.9324 2 13.3983 2 13.7658 2.15224C14.2559 2.35523 14.6452 2.74458 14.8482 3.23463C14.9409 3.45833 14.9772 3.71848 14.9914 4.09794C15.0122 4.65566 15.2982 5.17191 15.7816 5.45096C16.2649 5.73002 16.855 5.71959 17.3484 5.4588C17.6841 5.28136 17.9276 5.18269 18.1676 5.15109C18.6935 5.08185 19.2254 5.22436 19.6462 5.54727C19.9618 5.78945 20.1948 6.19297 20.6607 7C21.1267 7.80703 21.3596 8.21055 21.4116 8.60497C21.4808 9.13087 21.3383 9.66273 21.0154 10.0835C20.868 10.2757 20.6608 10.4371 20.3392 10.6392C19.8667 10.9361 19.5626 11.4418 19.5626 11.9999C19.5626 12.558 19.8666 13.0639 20.3392 13.3608C20.6607 13.5628 20.8679 13.7243 21.0153 13.9164C21.3382 14.3372 21.4807 14.8691 21.4115 15.395C21.3595 15.7894 21.1266 16.1929 20.6606 16.9999C20.1947 17.807 19.9617 18.2105 19.6461 18.4527C19.2253 18.7756 18.6934 18.9181 18.1675 18.8488C17.9275 18.8172 17.6841 18.7186 17.3484 18.5412C16.8549 18.2804 16.2648 18.2699 15.7815 18.549C15.2982 18.8281 15.0122 19.3443 14.9914 19.902C14.9772 20.2815 14.9409 20.5417 14.8482 20.7654C14.6452 21.2554 14.2559 21.6448 13.7658 21.8478C13.3983 22 12.9324 22 12.0005 22C11.0686 22 10.6027 22 10.2351 21.8478C9.74505 21.6448 9.35571 21.2554 9.15272 20.7654C9.06006 20.5417 9.0238 20.2815 9.0096 19.9021C8.98874 19.3443 8.70273 18.8281 8.21939 18.549C7.73605 18.27 7.14596 18.2804 6.65253 18.5412C6.31681 18.7186 6.07338 18.8173 5.83333 18.8489C5.30743 18.9181 4.77557 18.7756 4.35475 18.4527C4.03913 18.2106 3.80616 17.807 3.34022 17C2.87428 16.193 2.64131 15.7894 2.58938 15.395C2.52015 14.8691 2.66266 14.3373 2.98557 13.9165C3.13297 13.7244 3.34013 13.5629 3.66167 13.3608C4.13424 13.0639 4.43832 12.5581 4.43835 12C4.43838 11.4419 4.13429 10.936 3.66167 10.639C3.34019 10.437 3.13305 10.2756 2.98566 10.0835C2.66276 9.66266 2.52025 9.1308 2.58948 8.60491C2.64141 8.21048 2.87438 7.80697 3.34032 6.99993C3.80626 6.1929 4.03923 5.78938 4.35485 5.5472C4.77567 5.22429 5.30753 5.08178 5.83342 5.15102C6.07349 5.18262 6.31693 5.2813 6.65268 5.45876C7.14608 5.71954 7.73612 5.72996 8.21943 5.45093C8.70274 5.17189 8.98875 4.65568 9.0096 4.09799C9.02379 3.7185 9.06005 3.45834 9.15272 3.23463C9.35571 2.74458 9.74505 2.35523 10.2351 2.15224C10.6027 2 11.0686 2 12.0005 2Z\"/></g>", "share": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path d=\"M19.5 5.5C19.5 6.88071 18.3807 8 17 8C15.6193 8 14.5 6.88071 14.5 5.5C14.5 4.11929 15.6193 3 17 3C18.3807 3 19.5 4.11929 19.5 5.5Z\"/><path d=\"M14.5 18.5C14.5 17.1193 15.6193 16 17 16C18.3807 16 19.5 17.1193 19.5 18.5C19.5 19.8807 18.3807 21 17 21C15.6193 21 14.5 19.8807 14.5 18.5Z\"/><path d=\"M4.5 12C4.5 10.6193 5.61929 9.5 7 9.5C8.38071 9.5 9.5 10.6193 9.5 12C9.5 13.3807 8.38071 14.5 7 14.5C5.61929 14.5 4.5 13.3807 4.5 12Z\"/><path d=\"M9.09668 13.3628L14.9038 17.1374\"/><path d=\"M9.09668 10.6372L14.9039 6.86258\"/></g>", "sort-vertical": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\"><path d=\"M16 18L16 6M12 10.125L16 6L20 10.125\"/><path d=\"M8 6L8 18M4 13.875L8 18L12 13.875\"/></g>", "sun-2": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><circle cx=\"12\" cy=\"12\" r=\"5\"/><path d=\"M12 2V4\"/><path d=\"M12 20V22\"/><path d=\"M4 12L2 12\"/><path d=\"M22 12L20 12\"/><path d=\"M19.7773 4.22217L17.5553 6.25375\"/><path d=\"M4.22266 4.22217L6.44467 6.25375\"/><path d=\"M6.44531 17.5557L4.22309 19.7779\"/><path d=\"M19.7773 19.7778L17.5553 17.5555\"/></g>", "trash-bin-minimalistic": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path d=\"M9.1709 4C9.58273 2.83481 10.694 2 12.0002 2C13.3064 2 14.4177 2.83481 14.8295 4\"/><path d=\"M20.5001 6H3.5\"/><path d=\"M18.8332 8.5L18.3732 15.3991C18.1962 18.054 18.1077 19.3815 17.2427 20.1907C16.3777 21 15.0473 21 12.3865 21H11.6132C8.95235 21 7.62195 21 6.75694 20.1907C5.89194 19.3815 5.80344 18.054 5.62644 15.3991L5.1665 8.5\"/><path d=\"M9.5 11L10 16\"/><path d=\"M14.5 11L14 16\"/></g>", "undo-left": "<path fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"1.5\" d=\"M4 7H15C16.8692 7 17.8039 7 18.5 7.40193C18.9561 7.66523 19.3348 8.04394 19.5981 8.49999C20 9.19615 20 10.1308 20 12C20 13.8692 20 14.8038 19.5981 15.5C19.3348 15.9561 18.9561 16.3348 18.5 16.5981C17.8039 17 16.8692 17 15 17H8.00001M7 10L4 7L7 4\"/>", "user-circle": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><circle cx=\"12\" cy=\"9\" r=\"3\"/><circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M17.9696 20C17.8105 17.1085 16.9252 15 12.0004 15C7.0757 15 6.1904 17.1085 6.03125 20\"/></g>", "users-group-rounded": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><circle cx=\"9\" cy=\"6\" r=\"4\"/><path d=\"M15 9C16.6569 9 18 7.65685 18 6C18 4.34315 16.6569 3 15 3\"/><ellipse cx=\"9\" cy=\"17\" rx=\"7\" ry=\"4\"/><path d=\"M18 14C19.7542 14.3847 21 15.3589 21 16.5C21 17.5293 19.9863 18.4229 18.5 18.8704\"/></g>", "wallet-2": "<g fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-width=\"1.5\"><path stroke-linejoin=\"round\" d=\"M7 15L7 9\"/><path d=\"M18.2308 9H20.8333C20.9167 9 20.9583 9 20.9935 9.00214C21.5328 9.03496 21.9623 9.43384 21.9977 9.9346C22 9.96726 22 10.006 22 10.0833V13.9167C22 13.994 22 14.0327 21.9977 14.0654C21.9623 14.5662 21.5328 14.965 20.9935 14.9979C20.9583 15 20.9167 15 20.8333 15H18.2308C16.4465 15 15 13.6569 15 12C15 10.3431 16.4465 9 18.2308 9Z\"/><path d=\"M20.965 9C20.8873 7.1277 20.6366 5.97975 19.8284 5.17157C18.6569 4 16.7712 4 13 4H10C6.22876 4 4.34315 4 3.17157 5.17157C2 6.34315 2 8.22876 2 12C2 15.7712 2 17.6569 3.17157 18.8284C4.34315 20 6.22876 20 10 20H13C16.7712 20 18.6569 20 19.8284 18.8284C20.6366 18.0203 20.8873 16.8723 20.965 15\"/><path stroke-linejoin=\"round\" d=\"M17.9912 12H18.0002\"/></g>"};

  function cx() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) if (arguments[i]) out.push(arguments[i]);
    return out.join(' ');
  }
  function omit(obj, keys) {
    var o = {};
    for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k) && keys.indexOf(k) < 0) o[k] = obj[k];
    return o;
  }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }

  // ---------- numbers (formato argentino) ----------
  var MINUS = '−', NB = ' ';
  function groupInt(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function splitNumber(value, decimals) {
    var fixed = Math.abs(value).toFixed(decimals);
    var parts = fixed.split('.');
    return { neg: value < 0 && Number(fixed) !== 0, int: groupInt(parts[0]), dec: parts[1] || '' };
  }
  function formatAmount(value, o) {
    o = o || {};
    var d = o.decimals == null ? 2 : o.decimals;
    var p = splitNumber(value, d);
    var sign = p.neg ? MINUS + NB : (o.sign === 'always' && value > 0 ? '+' + NB : '');
    var cur = o.currency === null || o.currency === '' ? '' : (o.currency || '$') + NB;
    return sign + cur + p.int + (d ? ',' + p.dec : '') + (o.unit ? NB + o.unit : '');
  }
  function formatCompact(value, currency) {
    var v = Math.abs(value), s;
    if (v >= 1e6) s = (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace('.', ',').replace(/,0$/, '') + NB + 'M';
    else if (v >= 1e3) s = groupInt(String(Math.round(v / 1e3))) + NB + 'mil';
    else s = String(Math.round(v));
    return (value < 0 ? MINUS + NB : '') + (currency === null ? '' : (currency || '$') + NB) + s;
  }
  function Sep(p) { return h('span', { className: 'fa-sep' }, p.c); }
  function withSeps(str) {
    var out = [];
    String(str).split('.').forEach(function (chunk, i) {
      if (i) out.push(h(Sep, { key: 's' + i, c: '.' }));
      out.push(h(Fragment, { key: 'c' + i }, chunk));
    });
    return out;
  }

  // ---------- Icon ----------
  function Icon(p) {
    var size = p.size || 20;
    return h('svg', {
      className: cx('fa-icon', p.className), width: size, height: size, viewBox: '0 0 24 24',
      'aria-hidden': p.label ? undefined : true, role: p.label ? 'img' : undefined, 'aria-label': p.label,
      style: p.style, focusable: 'false', dangerouslySetInnerHTML: { __html: ICONS[p.name] || '' }
    });
  }

  // ---------- Logo ----------
  function ringSegs(r, sw, halfGap, filled, animate) {
    var out = [], c = 24, segs = 6;
    for (var i = 0; i < segs; i++) {
      var a0 = (-90 + i * 360 / segs + halfGap) * Math.PI / 180;
      var a1 = (-90 + (i + 1) * 360 / segs - halfGap) * Math.PI / 180;
      var d = 'M' + (c + r * Math.cos(a0)).toFixed(2) + ' ' + (c + r * Math.sin(a0)).toFixed(2) +
        'A' + r + ' ' + r + ' 0 0 1 ' + (c + r * Math.cos(a1)).toFixed(2) + ' ' + (c + r * Math.sin(a1)).toFixed(2);
      out.push(h('path', {
        key: i, d: d, strokeWidth: sw, className: cx('fa-ring__seg', i < filled && 'is-on'),
        style: animate && i < filled ? { animationDelay: (i * 90) + 'ms' } : undefined
      }));
    }
    return out;
  }
  function Mark(p) {
    var size = p.size || 32, small = size <= 20;
    return h('svg', {
      className: cx('fa-ring', p.animate && 'is-anim', p.className), width: size, height: size, viewBox: '0 0 48 48',
      role: p.decorative ? undefined : 'img', 'aria-hidden': p.decorative ? true : undefined,
      'aria-label': p.decorative ? undefined : (p.label || 'Financitapp')
    }, ringSegs(15, small ? 6 : 5, small ? 10 : 7, p.filled == null ? 4 : p.filled, p.animate));
  }
  function Logo(p) {
    if (p.variant === 'mark') return h(Mark, p);
    var s = p.size || 20;
    return h('span', {
      className: cx('fa-logo', p.className), role: 'img', 'aria-label': 'Financitapp',
      style: { gap: Math.round(s * 0.4) + 'px', fontSize: s + 'px' }
    }, h(Mark, { size: Math.round(s * 1.5), animate: p.animate, decorative: true }),
      h('span', { className: 'fa-logo__word', 'aria-hidden': true }, 'financitapp'));
  }

  // ---------- Amount ----------
  function Amount(p) {
    var d = p.decimals == null ? 2 : p.decimals;
    var parts = splitNumber(p.value, d);
    var tone = p.tone || 'neutral';
    if (tone === 'auto') tone = p.value > 0 ? 'up' : p.value < 0 ? 'down' : 'neutral';
    var sign = parts.neg ? MINUS + NB : (p.sign === 'always' && p.value > 0 ? '+' + NB : '');
    var cur = p.currency === null || p.currency === '' ? null : (p.currency || '$');
    var fade = p.fadeCents != null ? p.fadeCents : !p.unit;
    var dec = d ? [h(Sep, { key: 'sep', c: ',' }), parts.dec] : null;
    return h('span', {
      className: cx('fa-amount', 'fa-amount--' + (p.size || 'md'), 'fa-tone--' + tone, p.tabular && 'is-tabular', p.className)
    }, sign, cur ? cur + NB : null, withSeps(parts.int),
      dec ? (fade ? h('span', { className: 'fa-cents' }, dec) : dec) : null,
      p.unit ? NB + p.unit : null);
  }

  function Stat(p) {
    return h('div', { className: cx('fa-stat', p.className) },
      h('div', { className: 'fa-stat__label' }, p.icon && h(Icon, { name: p.icon, size: 16 }), p.label),
      h(Amount, { value: p.value, currency: p.currency, decimals: p.decimals, unit: p.unit, size: p.size || 'lg', tone: p.tone }),
      (p.delta != null || p.hint) && h('div', { className: 'fa-stat__foot' },
        p.delta != null && h(Amount, {
          value: p.delta, currency: null, unit: '%', decimals: 1, sign: 'always', size: 'sm',
          tone: p.invertDelta ? (p.delta > 0 ? 'down' : p.delta < 0 ? 'up' : 'neutral') : 'auto'
        }),
        p.hint && h('span', { className: 'fa-stat__hint' }, p.hint)));
  }

  // ---------- Button ----------
  function Button(p) {
    var variant = p.variant || 'secondary', size = p.size || 'md';
    var rest = omit(p, ['variant', 'size', 'icon', 'iconOnly', 'kbd', 'className', 'children', 'iconRight']);
    var isz = size === 'lg' ? 20 : size === 'sm' ? 16 : 18;
    return h('button', Object.assign({ type: 'button' }, rest, {
      className: cx('fa-btn', 'fa-btn--' + variant, 'fa-btn--' + size, p.iconOnly && 'fa-btn--icon', p.className)
    }), p.icon && h(Icon, { name: p.icon, size: isz }),
      p.iconOnly ? null : p.children,
      p.iconRight && h(Icon, { name: p.iconRight, size: isz }),
      p.kbd && h('kbd', { className: 'fa-kbd' }, p.kbd));
  }

  // ---------- Fields ----------
  function Field(p) {
    return h('div', { className: cx('fa-field', p.error && 'is-error', p.className), style: p.style },
      p.label && h('label', { className: 'fa-field__label', htmlFor: p.id }, p.label),
      p.children,
      (p.error || p.hint) && h('div', { className: 'fa-field__hint', id: p.id + '-hint' }, p.error || p.hint));
  }
  function describedBy(p, id) { return (p.error || p.hint) ? id + '-hint' : undefined; }

  function TextField(p) {
    var autoId = useId(), id = p.id || autoId;
    var rest = omit(p, ['label', 'hint', 'error', 'icon', 'suffix', 'className', 'size', 'style', 'id']);
    return h(Field, { id: id, label: p.label, hint: p.hint, error: p.error, className: p.className, style: p.style },
      h('div', { className: cx('fa-input', 'fa-input--' + (p.size || 'md')) },
        p.icon && h(Icon, { name: p.icon, size: 18, className: 'fa-input__icon' }),
        h('input', Object.assign({
          id: id, className: 'fa-input__el', 'aria-invalid': p.error ? true : undefined, 'aria-describedby': describedBy(p, id)
        }, rest)),
        p.suffix && h('span', { className: 'fa-input__suffix' }, p.suffix)));
  }

  function parseAR(str) {
    var s = String(str).replace(/\./g, '').replace(',', '.').replace(MINUS, '-');
    var n = parseFloat(s);
    return isNaN(n) ? null : n;
  }
  function formatTyping(raw, allowNeg) {
    var neg = !!allowNeg && /^\s*[-−]/.test(raw);
    var s = raw.replace(/[^0-9,]/g, '');
    var ci = s.indexOf(',');
    var intPart = ci >= 0 ? s.slice(0, ci) : s;
    var decPart = ci >= 0 ? s.slice(ci + 1).replace(/,/g, '').slice(0, 2) : null;
    intPart = intPart.replace(/^0+(?=\d)/, '');
    if (intPart === '' && decPart !== null) intPart = '0';
    return (neg ? MINUS : '') + groupInt(intPart) + (decPart !== null ? ',' + decPart : '');
  }
  function textFor(value) {
    if (value == null || value === '') return '';
    var p = splitNumber(Number(value), 2);
    return (p.neg ? MINUS : '') + p.int + ',' + p.dec;
  }
  function AmountInput(p) {
    var autoId = useId(), id = p.id || autoId;
    var st = useState(function () { return textFor(p.defaultValue); }), text = st[0], setText = st[1];
    var ref = useRef(null), caret = useRef(null);
    useLayoutEffect(function () {
      if (caret.current != null && ref.current && document.activeElement === ref.current) {
        ref.current.setSelectionRange(caret.current, caret.current);
        caret.current = null;
      }
    });
    function emit(t) { if (p.onChange) p.onChange(t === '' || t === MINUS ? null : parseAR(t)); }
    function onChange(e) {
      var raw = e.target.value, pos = e.target.selectionStart == null ? raw.length : e.target.selectionStart;
      var sig = raw.slice(0, pos).replace(/[^0-9,]/g, '').length;
      var t = formatTyping(raw, p.allowNegative);
      var i = t.charAt(0) === MINUS ? 1 : 0, seen = 0;
      while (i < t.length && seen < sig) { if (/[0-9,]/.test(t.charAt(i))) seen++; i++; }
      caret.current = i;
      setText(t);
      emit(t);
    }
    function onBlur() {
      if (!text || text === MINUS) return;
      var n = parseAR(text);
      if (n != null) setText(textFor(n));
    }
    var neg = text.charAt(0) === MINUS, body = neg ? text.slice(1) : text, ci = body.indexOf(',');
    var intPart = ci >= 0 ? body.slice(0, ci) : body, decPart = ci >= 0 ? body.slice(ci) : '';
    return h(Field, { id: id, label: p.label, hint: p.hint, error: p.error, className: p.className, style: p.style },
      h('div', {
        className: cx('fa-amountinput', 'fa-amountinput--' + (p.size || 'lg')),
        onPointerDown: function (e) { if (e.target !== ref.current) { e.preventDefault(); ref.current && ref.current.focus(); } }
      },
        h('span', { className: 'fa-amountinput__cur' }, p.currency || '$'),
        h('span', { className: 'fa-amountinput__box' },
          h('span', { className: 'fa-amountinput__mirror', 'aria-hidden': true },
            text === '' ? h('span', { className: 'fa-amountinput__ph' }, p.placeholder || '0,00') :
              [neg ? MINUS : null, h(Fragment, { key: 'i' }, withSeps(intPart)),
                decPart ? h('span', { key: 'd', className: 'fa-cents' }, decPart) : null]),
          h('input', {
            id: id, ref: ref, className: 'fa-amountinput__el', inputMode: 'decimal', autoComplete: 'off',
            value: text, onChange: onChange, onBlur: onBlur, name: p.name,
            'aria-invalid': p.error ? true : undefined, 'aria-describedby': describedBy(p, id)
          }))));
  }

  function useOutside(ref, onOut, active) {
    useEffect(function () {
      if (!active) return undefined;
      function f(e) { if (ref.current && !ref.current.contains(e.target)) onOut(); }
      document.addEventListener('pointerdown', f);
      return function () { document.removeEventListener('pointerdown', f); };
    }, [active]);
  }

  function Select(p) {
    var autoId = useId(), id = p.id || autoId, opts = p.options || [];
    var sv = useState(p.defaultValue != null ? p.defaultValue : null), inner = sv[0], setInner = sv[1];
    var value = p.value !== undefined ? p.value : inner;
    var so = useState(!!p.defaultOpen), open = so[0], setOpen = so[1];
    var sa = useState(function () { var i = opts.map(function (o) { return o.value; }).indexOf(p.value !== undefined ? p.value : p.defaultValue); return i < 0 ? 0 : i; }), act = sa[0], setAct = sa[1];
    var root = useRef(null), btn = useRef(null);
    useOutside(root, function () { setOpen(false); }, open);
    var sel = opts.filter(function (o) { return o.value === value; })[0];
    function choose(o) { setInner(o.value); if (p.onChange) p.onChange(o.value); setOpen(false); if (btn.current) btn.current.focus(); }
    function openList() { var i = opts.indexOf(sel); setAct(i < 0 ? 0 : i); setOpen(true); }
    function onKey(e) {
      if (!open) {
        if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openList(); }
        return;
      }
      if (e.key === 'ArrowDown') { e.preventDefault(); setAct(Math.min(opts.length - 1, act + 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setAct(Math.max(0, act - 1)); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(opts[act]); }
      else if (e.key === 'Escape' || e.key === 'Tab') setOpen(false);
    }
    return h(Field, { id: id, label: p.label, hint: p.hint, error: p.error, className: p.className, style: p.style },
      h('div', { className: 'fa-select', ref: root },
        h('button', {
          id: id, ref: btn, type: 'button', className: cx('fa-select__trigger', open && 'is-open'),
          'aria-haspopup': 'listbox', 'aria-expanded': open, 'aria-controls': id + '-list',
          'aria-activedescendant': open ? id + '-o' + act : undefined, 'aria-describedby': describedBy(p, id),
          onClick: function () { if (open) setOpen(false); else openList(); }, onKeyDown: onKey
        },
          sel && sel.icon && h(Icon, { name: sel.icon, size: 18 }),
          h('span', { className: cx('fa-select__value', !sel && 'is-placeholder') }, sel ? sel.label : (p.placeholder || 'Elegí una opción')),
          h(Icon, { name: 'alt-arrow-down', size: 16, className: 'fa-select__chev' })),
        open && h('ul', { id: id + '-list', role: 'listbox', className: 'fa-pop fa-select__list' },
          opts.map(function (o, i) {
            return h('li', {
              key: o.value, id: id + '-o' + i, role: 'option', 'aria-selected': o.value === value,
              className: cx('fa-option', i === act && 'is-active'),
              onPointerEnter: function () { setAct(i); }, onClick: function () { choose(o); }
            }, o.icon && h(Icon, { name: o.icon, size: 18 }),
              h('span', { className: 'fa-option__label' }, o.label),
              o.hint && h('span', { className: 'fa-option__hint' }, o.hint),
              h('span', { className: 'fa-option__check' }, o.value === value && h(Icon, { name: 'check-circle', size: 16 })));
          }))));
  }

  function Toggle(p) {
    var sc = useState(!!p.defaultChecked), inner = sc[0], setInner = sc[1];
    var on = p.checked !== undefined ? p.checked : inner;
    var autoId = useId();
    function flip() { if (p.disabled) return; setInner(!on); if (p.onChange) p.onChange(!on); }
    var sw = h('button', {
      type: 'button', role: 'switch', id: autoId, 'aria-checked': on, disabled: p.disabled,
      'aria-label': p.label ? undefined : p['aria-label'], className: cx('fa-switch', on && 'is-on'), onClick: flip
    }, h('span', { className: 'fa-switch__knob' }));
    if (!p.label) return sw;
    return h('div', { className: cx('fa-switchrow', p.disabled && 'is-disabled', p.className) },
      h('label', { htmlFor: autoId, className: 'fa-switchrow__text' },
        h('span', { className: 'fa-switchrow__label' }, p.label),
        p.hint && h('span', { className: 'fa-switchrow__hint' }, p.hint)),
      sw);
  }

  // ---------- ThemeToggle (arrastrable) ----------
  function docTheme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function ThemeToggle(p) {
    var stt = useState(function () { return p.defaultTheme || docTheme(); }), inner = stt[0], setInner = stt[1];
    var cur = p.theme || inner;
    var MAX = 64 - 28 - 4;
    var sd = useState(null), drag = sd[0], setDrag = sd[1];
    function apply(next) {
      setInner(next);
      if (p.applyToDocument !== false) document.documentElement.setAttribute('data-theme', next);
      if (p.onChange) p.onChange(next);
    }
    var base = cur === 'dark' ? MAX : 0;
    var x = drag ? Math.max(0, Math.min(MAX, base + drag.dx)) : base;
    var t = x / MAX;
    function down(e) { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag({ x0: e.clientX, dx: 0, moved: false }); }
    function move(e) { if (!drag) return; var dx = e.clientX - drag.x0; setDrag({ x0: drag.x0, dx: dx, moved: drag.moved || Math.abs(dx) > 3 }); }
    function up() {
      if (!drag) return;
      var next = drag.moved ? (x > MAX / 2 ? 'dark' : 'light') : (cur === 'dark' ? 'light' : 'dark');
      setDrag(null);
      if (next !== cur) apply(next);
    }
    return h('button', {
      type: 'button', role: 'switch', 'aria-checked': cur === 'dark', 'aria-label': p['aria-label'] || 'Tema oscuro',
      className: cx('fa-theme', drag && drag.moved && 'is-dragging', p.className),
      onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: function () { setDrag(null); },
      onKeyDown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apply(cur === 'dark' ? 'light' : 'dark'); } }
    },
      h(Icon, { name: 'sun-2', size: 16, className: 'fa-theme__end fa-theme__sun' }),
      h(Icon, { name: 'moon', size: 16, className: 'fa-theme__end fa-theme__moon' }),
      h('span', { className: 'fa-theme__knob', style: { transform: 'translateX(' + x + 'px)' } },
        h(Icon, { name: 'sun-2', size: 16, style: { opacity: 1 - t } }),
        h(Icon, { name: 'moon', size: 16, style: { opacity: t } })));
  }

  // ---------- Tabs ----------
  function Tabs(p) {
    var items = p.items || [];
    var sv = useState(p.defaultValue != null ? p.defaultValue : (items[0] && items[0].value)), inner = sv[0], setInner = sv[1];
    var value = p.value !== undefined ? p.value : inner;
    var refs = useRef({});
    var si = useState(null), ind = si[0], setInd = si[1];
    function measure() { var el = refs.current[value]; if (el) setInd({ x: el.offsetLeft, w: el.offsetWidth }); }
    useLayoutEffect(measure, [value, items.length]);
    useEffect(function () { if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure); }, []);
    function choose(v) { setInner(v); if (p.onChange) p.onChange(v); }
    function onKey(e, i) {
      var n = items.length, j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : -1;
      if (j < 0) return;
      e.preventDefault(); choose(items[j].value); refs.current[items[j].value].focus();
    }
    return h('div', { role: 'tablist', 'aria-label': p['aria-label'], className: cx('fa-tabs', 'fa-tabs--' + (p.variant || 'line'), p.className) },
      ind && h('span', { className: 'fa-tabs__ind', 'aria-hidden': true, style: { width: ind.w + 'px', transform: 'translateX(' + ind.x + 'px)' } }),
      items.map(function (it, i) {
        var on = it.value === value;
        return h('button', {
          key: it.value, ref: function (el) { refs.current[it.value] = el; }, type: 'button', role: 'tab',
          'aria-selected': on, tabIndex: on ? 0 : -1, className: cx('fa-tab', on && 'is-on'),
          onClick: function () { choose(it.value); }, onKeyDown: function (e) { onKey(e, i); }
        }, it.icon && h(Icon, { name: it.icon, size: 16 }), it.label,
          it.count != null && h('span', { className: 'fa-tab__count' }, it.count));
      }));
  }

  // ---------- Chip ----------
  function Chip(p) {
    var ss = useState(!!p.defaultSelected), inner = ss[0], setInner = ss[1];
    var on = p.selected !== undefined ? p.selected : inner;
    return h('span', { className: cx('fa-chip', on && 'is-on', p.onRemove && 'has-x', p.className) },
      h('button', {
        type: 'button', className: 'fa-chip__main', 'aria-pressed': p.onRemove ? undefined : on,
        onClick: function () { if (p.onRemove) return; setInner(!on); if (p.onToggle) p.onToggle(!on); }
      }, p.icon && h(Icon, { name: p.icon, size: 16 }), p.label,
        p.count != null && h('span', { className: 'fa-chip__count' }, p.count)),
      p.onRemove && h('button', { type: 'button', className: 'fa-chip__x', 'aria-label': 'Quitar ' + p.label, onClick: p.onRemove },
        h(Icon, { name: 'close-circle', size: 16 })));
  }

  // ---------- Table ----------
  function Table(p) {
    var cols = p.columns || [];
    var ss = useState(p.defaultSort || null), sort = ss[0], setSort = ss[1];
    var rows = useMemo(function () {
      var r = (p.rows || []).slice();
      if (sort) r.sort(function (a, b) {
        var x = a[sort.key], y = b[sort.key];
        var c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es');
        return sort.dir === 'asc' ? c : -c;
      });
      return r;
    }, [p.rows, sort]);
    function align(c) { return c.align || (c.amount ? 'right' : 'left'); }
    function toggle(c) {
      setSort(sort && sort.key === c.key ? { key: c.key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: c.amount ? 'desc' : 'asc' });
    }
    function cell(c, r) {
      var v = r[c.key];
      if (c.render) return c.render(v, r);
      if (c.amount && typeof v === 'number') return h(Amount, { value: v, currency: c.currency, tone: c.tone || 'neutral', sign: c.sign, size: 'sm', tabular: true });
      return v;
    }
    return h('div', { className: cx('fa-table-wrap', p.className) },
      h('table', { className: 'fa-table' },
        p.caption && h('caption', { className: 'fa-sr' }, p.caption),
        h('thead', null, h('tr', null, cols.map(function (c) {
          var on = sort && sort.key === c.key;
          return h('th', {
            key: c.key, scope: 'col', style: { width: c.width, textAlign: align(c) },
            'aria-sort': on ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined
          }, c.sortable ? h('button', { type: 'button', className: cx('fa-th-sort', on && 'is-on'), onClick: function () { toggle(c); } },
            c.label, h(Icon, { name: 'sort-vertical', size: 14 })) : c.label);
        }))),
        h('tbody', null, rows.map(function (r, i) {
          return h('tr', {
            key: r.id != null ? r.id : i, className: p.onRowClick ? 'is-click' : undefined,
            onClick: p.onRowClick ? function () { p.onRowClick(r); } : undefined
          }, cols.map(function (c) {
            return h('td', { key: c.key, style: { textAlign: align(c) }, className: c.muted ? 'is-muted' : undefined }, cell(c, r));
          }));
        })),
        p.footer && h('tfoot', null, h('tr', null, cols.map(function (c) {
          var v = p.footer[c.key];
          return h('td', { key: c.key, style: { textAlign: align(c) } },
            v == null ? null : (c.amount && typeof v === 'number' ? h(Amount, { value: v, currency: c.currency, sign: c.sign, size: 'sm', tabular: true }) : v));
        })))));
  }

  // ---------- Charts ----------
  function useWidth(ref, fallback) {
    var sw = useState(fallback), w = sw[0], setW = sw[1];
    useLayoutEffect(function () {
      var el = ref.current;
      if (!el) return undefined;
      setW(el.clientWidth || fallback);
      if (!window.ResizeObserver) return undefined;
      var ro = new ResizeObserver(function (es) { setW(Math.round(es[0].contentRect.width) || fallback); });
      ro.observe(el);
      return function () { ro.disconnect(); };
    }, []);
    return w;
  }
  function niceMax(v) {
    if (v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  function Tip(p) {
    var left = Math.min(Math.max(p.x, 80), p.W - 80);
    return h('div', { className: 'fa-tip', style: { left: left + 'px', top: p.y + 'px' } },
      h('div', { className: 'fa-tip__title' }, p.title), p.children);
  }
  function niceStep(v) {
    var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  function scaleY(data, T, ih, zero) {
    var vals = data.map(function (d) { return d.value; });
    var min, max;
    if (zero) {
      max = niceMax(Math.max.apply(null, vals.concat([0])));
      var minv = Math.min.apply(null, vals.concat([0]));
      min = minv < 0 ? -niceMax(-minv) : 0;
    } else {
      var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
      var step = niceStep(((hi - lo) || Math.abs(hi) || 1) / 4);
      min = Math.floor(lo / step) * step; max = Math.ceil(hi / step) * step;
      if (max - min < step * 4) max = min + step * 4;
    }
    return { min: min, max: max, y: function (v) { return T + ih - (v - min) / (max - min) * ih; } };
  }

  function LineChart(p) {
    var data = p.data || [], H = p.height || 220, ref = useRef(null), W = useWidth(ref, 560);
    var L = 64, R = 16, T = 12, B = 28, iw = Math.max(10, W - L - R), ih = H - T - B;
    var sc = scaleY(data, T, ih, !!p.zero), y = sc.y;
    var step = iw / Math.max(1, data.length - 1);
    function x(i) { return data.length < 2 ? L + iw / 2 : L + i * step; }
    var hi = p.highlight == null ? data.length - 1 : p.highlight;
    var shv = useState(null), hov = shv[0], setHov = shv[1];
    function onMove(e) {
      var r = ref.current.getBoundingClientRect();
      setHov(Math.max(0, Math.min(data.length - 1, Math.round((e.clientX - r.left - L) / step))));
    }
    var path = data.map(function (d, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(d.value).toFixed(1); }).join('');
    var ticks = [0, 1, 2, 3, 4].map(function (k) { return sc.min + (sc.max - sc.min) * k / 4; });
    var show = hov != null ? hov : null;
    return h('div', { className: cx('fa-chart', p.className), ref: ref, onPointerMove: onMove, onPointerLeave: function () { setHov(null); } },
      h('svg', { width: W, height: H, role: 'img', 'aria-label': p.label || 'Gráfico de línea' },
        ticks.map(function (t, k) {
          return h('g', { key: k },
            h('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), className: 'fa-chart__grid' }),
            h('text', { x: L - 10, y: y(t) + 4, textAnchor: 'end', className: 'fa-chart__ylab' }, formatCompact(t, p.currency)));
        }),
        data.map(function (d, i) {
          return h('text', { key: 'x' + i, x: x(i), y: H - 8, textAnchor: 'middle', className: cx('fa-chart__xlab', i === hi && 'is-hi') }, d.label);
        }),
        show != null && h('line', { x1: x(show), x2: x(show), y1: T, y2: T + ih, className: 'fa-chart__guide' }),
        h('path', { d: path, className: 'fa-chart__line' }),
        data[hi] && h('circle', { cx: x(hi), cy: y(data[hi].value), r: 4.5, className: 'fa-chart__dot is-hi' }),
        show != null && show !== hi && h('circle', { cx: x(show), cy: y(data[show].value), r: 4, className: 'fa-chart__dot' })),
      show != null && h(Tip, { x: x(show), y: y(data[show].value) - 12, W: W, title: data[show].title || data[show].label },
        h(Amount, { value: data[show].value, currency: p.currency, size: 'sm' })));
  }

  function barPath(x, y, w, base, r) {
    var hgt = base - y;
    if (hgt <= 0) return '';
    r = Math.min(r, w / 2, hgt);
    return 'M' + x + ' ' + base + 'V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'H' + (x + w - r) +
      'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) + 'V' + base + 'Z';
  }
  function BarChart(p) {
    var data = p.data || [], H = p.height || 220, ref = useRef(null), W = useWidth(ref, 560);
    var L = 64, R = 8, T = 12, B = 28, iw = Math.max(10, W - L - R), ih = H - T - B;
    var sc = scaleY(data, T, ih, true), y = sc.y, base = y(0);
    var n = Math.max(1, data.length), slot = iw / n, bw = Math.min(p.barWidth || 28, slot * 0.62);
    var hi = p.highlight == null ? data.length - 1 : p.highlight;
    var shv = useState(null), hov = shv[0], setHov = shv[1];
    function onMove(e) {
      var r = ref.current.getBoundingClientRect(), i = Math.floor((e.clientX - r.left - L) / slot);
      setHov(i >= 0 && i < data.length ? i : null);
    }
    var ticks = [0, 1, 2, 3, 4].map(function (k) { return sc.min + (sc.max - sc.min) * k / 4; });
    function bx(i) { return L + i * slot + (slot - bw) / 2; }
    return h('div', { className: cx('fa-chart', p.className), ref: ref, onPointerMove: onMove, onPointerLeave: function () { setHov(null); } },
      h('svg', { width: W, height: H, role: 'img', 'aria-label': p.label || 'Gráfico de barras' },
        ticks.map(function (t, k) {
          return h('g', { key: k },
            h('line', { x1: L, x2: W - R, y1: y(t), y2: y(t), className: 'fa-chart__grid' }),
            h('text', { x: L - 10, y: y(t) + 4, textAnchor: 'end', className: 'fa-chart__ylab' }, formatCompact(t, p.currency)));
        }),
        data.map(function (d, i) {
          return h('g', { key: i },
            h('path', { d: barPath(bx(i), y(Math.max(0, d.value)), bw, base, 3), className: cx('fa-chart__bar', i === hi && 'is-hi', i === hov && 'is-hov') }),
            h('text', { x: bx(i) + bw / 2, y: H - 8, textAnchor: 'middle', className: cx('fa-chart__xlab', i === hi && 'is-hi') }, d.label));
        })),
      hov != null && h(Tip, { x: bx(hov) + bw / 2, y: y(Math.max(0, data[hov].value)) - 10, W: W, title: data[hov].title || data[hov].label },
        h(Amount, { value: data[hov].value, currency: p.currency, size: 'sm' })));
  }

  var RING_SHADES = ['var(--gray-900)', 'var(--gray-700)', 'var(--gray-500)', 'var(--gray-400)', 'var(--gray-300)', 'var(--gray-200)'];
  function arcPath(c, r, a0, a1) {
    var p0 = [c + r * Math.cos(a0 * Math.PI / 180), c + r * Math.sin(a0 * Math.PI / 180)];
    var p1 = [c + r * Math.cos(a1 * Math.PI / 180), c + r * Math.sin(a1 * Math.PI / 180)];
    return 'M' + p0[0].toFixed(2) + ' ' + p0[1].toFixed(2) + 'A' + r + ' ' + r + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + p1[0].toFixed(2) + ' ' + p1[1].toFixed(2);
  }
  function RingChart(p) {
    var data = p.data || [], size = p.size || 196, sw = p.thickness || 22, r = (size - sw) / 2, c = size / 2;
    var total = data.reduce(function (s, d) { return s + d.value; }, 0) || 1;
    var gap = p.gap == null ? 1.6 : p.gap;
    var shv = useState(null), hov = shv[0], setHov = shv[1];
    var order = data.map(function (d, i) { return i; }).sort(function (a, b) { return data[b].value - data[a].value; });
    var rank = {};
    order.forEach(function (idx, k) { rank[idx] = k; });
    var a = -90, segs = data.map(function (d, i) {
      var sweep = d.value / total * 360, a0 = a + gap, a1 = Math.max(a0 + 0.5, a + sweep - gap);
      a += sweep;
      return h('path', {
        key: i, d: arcPath(c, r, a0, a1), strokeWidth: sw, className: cx('fa-ringchart__seg', hov != null && hov !== i && 'is-dim'),
        style: { stroke: RING_SHADES[Math.min(rank[i], RING_SHADES.length - 1)] },
        onPointerEnter: function () { setHov(i); }, onPointerLeave: function () { setHov(null); }
      });
    });
    var focus = hov != null ? data[hov] : null;
    return h('div', { className: cx('fa-ringchart', p.className) },
      h('div', { className: 'fa-ringchart__ring', style: { width: size + 'px', height: size + 'px' } },
        h('svg', { width: size, height: size, role: 'img', 'aria-label': p.label || 'Distribución' }, segs),
        h('div', { className: 'fa-ringchart__center' },
          h('div', { className: 'fa-ringchart__clabel' }, focus ? focus.label : (p.totalLabel || 'Total')),
          h(Amount, { value: focus ? focus.value : total, currency: p.currency, size: 'md', decimals: p.decimals == null ? 0 : p.decimals }))),
      p.legend !== false && h('ul', { className: 'fa-ringchart__legend' }, data.map(function (d, i) {
        return h('li', {
          key: i, className: cx('fa-legend', hov != null && hov !== i && 'is-dim'),
          onPointerEnter: function () { setHov(i); }, onPointerLeave: function () { setHov(null); }
        },
          h('span', { className: 'fa-legend__sw', style: { background: RING_SHADES[Math.min(rank[i], RING_SHADES.length - 1)] } }),
          h('span', { className: 'fa-legend__label' }, d.label),
          h('span', { className: 'fa-legend__pct' }, h(Amount, { value: d.value / total * 100, currency: null, unit: '%', decimals: 0, size: 'sm', tabular: true })),
          h('span', { className: 'fa-legend__val' }, h(Amount, { value: d.value, currency: p.currency, size: 'sm', tabular: true, decimals: p.decimals == null ? 0 : p.decimals })));
      })));
  }

  // ---------- Overlays ----------
  function useEsc(open, onClose) {
    useEffect(function () {
      if (!open) return undefined;
      function f(e) { if (e.key === 'Escape' && onClose) onClose(); }
      document.addEventListener('keydown', f);
      return function () { document.removeEventListener('keydown', f); };
    }, [open, onClose]);
  }
  function useAutoFocus(open, ref, enabled) {
    useEffect(function () {
      if (!open || !enabled || !ref.current) return;
      var el = ref.current.querySelector('[data-autofocus], input, select, textarea, button');
      if (el) el.focus({ preventScroll: true });
    }, [open]);
  }
  function Overlay(p) {
    return h('div', { className: cx('fa-overlay', p.place && 'fa-overlay--' + p.place, p.contained && 'is-contained') },
      h('div', { className: 'fa-scrim', onClick: p.onClose }), p.children);
  }
  function Modal(p) {
    var id = useId(), panel = useRef(null);
    useEsc(p.open, p.onClose);
    useAutoFocus(p.open, panel, p.autoFocus);
    if (!p.open) return null;
    return h(Overlay, { contained: p.contained, onClose: p.onClose },
      h('div', { className: cx('fa-modal', 'fa-modal--' + (p.size || 'md')), role: 'dialog', 'aria-modal': true, 'aria-labelledby': id, ref: panel },
        h('div', { className: 'fa-modal__head' },
          h('div', null,
            h('h2', { className: 'fa-modal__title', id: id }, p.title),
            p.description && h('p', { className: 'fa-modal__desc' }, p.description)),
          h(Button, { variant: 'ghost', size: 'sm', iconOnly: true, icon: 'close-circle', 'aria-label': 'Cerrar', onClick: p.onClose })),
        h('div', { className: 'fa-modal__body' }, p.children),
        p.footer && h('div', { className: 'fa-modal__foot' }, p.footer)));
  }
  function Sheet(p) {
    var id = useId(), panel = useRef(null);
    useEsc(p.open, p.onClose);
    useAutoFocus(p.open, panel, p.autoFocus);
    if (!p.open) return null;
    return h(Overlay, { contained: p.contained, onClose: p.onClose, place: 'right' },
      h('div', { className: 'fa-sheet', role: 'dialog', 'aria-modal': true, 'aria-labelledby': id, ref: panel, style: p.width ? { width: p.width + 'px' } : undefined },
        h('div', { className: 'fa-sheet__head' },
          h('div', null,
            p.eyebrow && h('div', { className: 'fa-sheet__eyebrow' }, p.eyebrow),
            h('h2', { className: 'fa-sheet__title', id: id }, p.title)),
          h(Button, { variant: 'ghost', size: 'sm', iconOnly: true, icon: 'close-circle', 'aria-label': 'Cerrar', onClick: p.onClose })),
        h('div', { className: 'fa-sheet__body' }, p.children),
        p.footer && h('div', { className: 'fa-sheet__foot' }, p.footer)));
  }
  function Toast(p) {
    return h('div', { className: cx('fa-toast', p.className), role: 'status' },
      p.icon && h(Icon, { name: p.icon, size: 18, className: 'fa-toast__icon' }),
      h('span', { className: 'fa-toast__msg' }, p.children || p.message),
      p.action && h('button', { type: 'button', className: 'fa-toast__action', onClick: p.action.onClick }, p.action.label),
      p.onClose && h('button', { type: 'button', className: 'fa-toast__x', 'aria-label': 'Cerrar aviso', onClick: p.onClose },
        h(Icon, { name: 'close-circle', size: 16 })));
  }
  function Toaster(p) {
    return h('div', { className: cx('fa-toaster', p.contained && 'is-contained'), 'aria-live': 'polite' },
      (p.toasts || []).map(function (t) { return h(Toast, Object.assign({ key: t.id }, t)); }));
  }

  function CommandMenu(p) {
    var id = useId();
    var sq = useState(''), q = sq[0], setQ = sq[1];
    var sa = useState(0), act = sa[0], setAct = sa[1];
    useEsc(p.open, p.onClose);
    var flat = [];
    var groups = (p.groups || []).map(function (g) {
      var items = g.items.filter(function (it) {
        return !q || norm(it.label + ' ' + (it.keywords || '') + ' ' + (it.hint || '')).indexOf(norm(q)) >= 0;
      });
      items.forEach(function (it) { flat.push(it); });
      return { label: g.label, items: items };
    }).filter(function (g) { return g.items.length; });
    useEffect(function () { setAct(0); }, [q]);
    if (!p.open) return null;
    function onKey(e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setAct(Math.min(flat.length - 1, act + 1)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setAct(Math.max(0, act - 1)); }
      else if (e.key === 'Enter' && flat[act]) { e.preventDefault(); if (p.onSelect) p.onSelect(flat[act]); }
    }
    var idx = -1;
    return h(Overlay, { contained: p.contained, onClose: p.onClose, place: 'top' },
      h('div', { className: 'fa-cmd', role: 'dialog', 'aria-label': p['aria-label'] || 'Buscar' },
        h('div', { className: 'fa-cmd__search' },
          h(Icon, { name: 'magnifer', size: 18 }),
          h('input', {
            className: 'fa-cmd__input', placeholder: p.placeholder || 'Buscá movimientos, cuentas o acciones', value: q,
            onChange: function (e) { setQ(e.target.value); }, onKeyDown: onKey, autoFocus: p.autoFocus,
            role: 'combobox', 'aria-expanded': true, 'aria-controls': id + '-l', 'aria-activedescendant': flat.length ? id + '-i' + act : undefined
          }),
          h('kbd', { className: 'fa-kbd' }, 'Esc')),
        h('div', { className: 'fa-cmd__list', role: 'listbox', id: id + '-l' },
          groups.length ? groups.map(function (g) {
            return h('div', { key: g.label, className: 'fa-cmd__group', role: 'group', 'aria-label': g.label },
              h('div', { className: 'fa-cmd__glabel', 'aria-hidden': true }, g.label),
              g.items.map(function (it) {
                idx++;
                var i = idx;
                return h('div', {
                  key: it.id, id: id + '-i' + i, role: 'option', 'aria-selected': i === act,
                  className: cx('fa-cmd__item', i === act && 'is-active'),
                  onPointerEnter: function () { setAct(i); }, onClick: function () { if (p.onSelect) p.onSelect(it); }
                }, it.icon && h(Icon, { name: it.icon, size: 18 }),
                  h('span', { className: 'fa-cmd__label' }, it.label),
                  it.hint && h('span', { className: 'fa-cmd__hint' }, it.hint),
                  it.kbd && h('kbd', { className: 'fa-kbd' }, it.kbd));
              }));
          }) : h('div', { className: 'fa-cmd__empty' }, 'Nada con “' + q + '”. Probá con otra palabra.')),
        h('div', { className: 'fa-cmd__foot' },
          h('span', null, h('kbd', { className: 'fa-kbd' }, '↑'), h('kbd', { className: 'fa-kbd' }, '↓'), ' para moverte'),
          h('span', null, h('kbd', { className: 'fa-kbd' }, '↵'), ' para abrir'))));
  }

  // ---------- Sidebar (reordenable) ----------
  var ROW = 36, ROW_GAP = 2, STEP = ROW + ROW_GAP;
  function Sidebar(p) {
    var si = useState(p.items || []), items = si[0], setItems = si[1];
    var sa = useState(p.defaultActive || (items[0] && items[0].id)), inner = sa[0], setInner = sa[1];
    var active = p.active !== undefined ? p.active : inner;
    var sd = useState(null), drag = sd[0], setDrag = sd[1];
    var ss = useState(null), settle = ss[0], setSettle = ss[1];
    var suppress = useRef(false);
    useEffect(function () {
      if (!settle) return undefined;
      var r1 = requestAnimationFrame(function () { r2 = requestAnimationFrame(function () { setSettle(null); }); }), r2;
      return function () { cancelAnimationFrame(r1); if (r2) cancelAnimationFrame(r2); };
    }, [settle]);
    function select(id) { setInner(id); if (p.onSelect) p.onSelect(id); }
    function commit(list) { setItems(list); if (p.onReorder) p.onReorder(list); }
    function target(d) { return Math.max(0, Math.min(items.length - 1, d.i + Math.round(d.dy / STEP))); }
    function moveItem(from, to) { var l = items.slice(), m = l.splice(from, 1)[0]; l.splice(to, 0, m); return l; }
    function down(e, i) { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag({ i: i, y0: e.clientY, dy: 0, on: false }); }
    function move(e) {
      if (!drag) return;
      var dy = e.clientY - drag.y0, on = drag.on || Math.abs(dy) > 4;
      setDrag({ i: drag.i, y0: drag.y0, dy: on ? dy : 0, on: on });
    }
    function up() {
      if (!drag) return;
      if (drag.on) {
        suppress.current = true;
        var to = target(drag);
        if (to !== drag.i) {
          setSettle({ id: items[drag.i].id, rem: drag.dy - (to - drag.i) * STEP });
          commit(moveItem(drag.i, to));
        } else setSettle({ id: items[drag.i].id, rem: drag.dy });
      }
      setDrag(null);
    }
    function shift(i) {
      if (!drag || !drag.on) return 0;
      var to = target(drag);
      if (i === drag.i) return drag.dy;
      if (drag.i < to && i > drag.i && i <= to) return -STEP;
      if (drag.i > to && i >= to && i < drag.i) return STEP;
      return 0;
    }
    function onKey(e, i) {
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      var to = e.key === 'ArrowUp' ? i - 1 : i + 1;
      if (to < 0 || to >= items.length) return;
      commit(moveItem(i, to));
      var el = e.currentTarget;
      requestAnimationFrame(function () { el.focus(); });
    }
    return h('nav', { className: cx('fa-sidebar', p.className), 'aria-label': p['aria-label'] || 'Principal' },
      h('div', { className: 'fa-sidebar__brand' }, p.brand || h(Logo, { size: 17 })),
      p.onSearch && h('button', { type: 'button', className: 'fa-sidebar__search', onClick: p.onSearch },
        h(Icon, { name: 'magnifer', size: 16 }), h('span', null, 'Buscar'), h('kbd', { className: 'fa-kbd' }, 'Ctrl K')),
      h('div', { className: 'fa-sidebar__label' }, p.sectionLabel || 'Tu espacio'),
      h('ul', { className: cx('fa-sidebar__list', drag && drag.on && 'is-dragging', settle && 'is-settling') },
        items.map(function (it, i) {
          var lifted = drag && drag.on && drag.i === i, settling = settle && settle.id === it.id;
          var ty = settling ? settle.rem : shift(i);
          return h('li', {
            key: it.id, className: cx('fa-navitem-wrap', lifted && 'is-lifted', settling && 'is-landing'),
            style: ty ? { transform: 'translateY(' + ty + 'px)' } : undefined
          }, h('button', {
            type: 'button', className: cx('fa-navitem', it.id === active && 'is-on'),
            'aria-current': it.id === active ? 'page' : undefined,
            'aria-describedby': p.reorderHint === false ? undefined : 'fa-sb-hint',
            onPointerDown: function (e) { down(e, i); }, onPointerMove: move, onPointerUp: up,
            onPointerCancel: function () { setDrag(null); },
            onClick: function () { if (suppress.current) { suppress.current = false; return; } select(it.id); },
            onKeyDown: function (e) { onKey(e, i); }
          }, it.icon && h(Icon, { name: it.icon, size: 18 }),
            h('span', { className: 'fa-navitem__label' }, it.label),
            it.badge != null && h('span', { className: 'fa-navitem__badge' }, it.badge)));
        })),
      h('span', { id: 'fa-sb-hint', className: 'fa-sr' }, 'Arrastrá para ordenar, o usá Alt y las flechas.'),
      p.footer && h('div', { className: 'fa-sidebar__foot' }, p.footer));
  }

  // ---------- Layout ----------
  function Panel(p) {
    return h('section', { className: cx('fa-panel', p.flush && 'is-flush', p.className), style: p.style },
      (p.title || p.action) && h('header', { className: 'fa-panel__head' },
        h('div', null,
          h('h3', { className: 'fa-panel__title' }, p.title),
          p.subtitle && h('p', { className: 'fa-panel__sub' }, p.subtitle)),
        p.action),
      h('div', { className: 'fa-panel__body' }, p.children));
  }
  function AppShell(p) {
    return h('div', { className: cx('fa-shell', p.className), style: p.height ? { height: p.height + 'px' } : undefined },
      p.sidebar,
      h('main', { className: 'fa-shell__main' },
        (p.title || p.actions) && h('header', { className: 'fa-shell__head' },
          h('div', null,
            p.eyebrow && h('div', { className: 'fa-shell__eyebrow' }, p.eyebrow),
            h('h1', { className: 'fa-shell__title' }, p.title)),
          h('div', { className: 'fa-shell__actions' }, p.actions)),
        h('div', { className: 'fa-shell__body' }, p.children)));
  }

  var api = {
    Logo: Logo, Mark: Mark, Icon: Icon, Amount: Amount, Stat: Stat, Button: Button,
    TextField: TextField, AmountInput: AmountInput, Select: Select, Toggle: Toggle, ThemeToggle: ThemeToggle,
    Chip: Chip, Tabs: Tabs, Sidebar: Sidebar, CommandMenu: CommandMenu,
    Table: Table, LineChart: LineChart, BarChart: BarChart, RingChart: RingChart,
    Modal: Modal, Sheet: Sheet, Toast: Toast, Toaster: Toaster, Panel: Panel, AppShell: AppShell,
    formatAmount: formatAmount, formatCompact: formatCompact, parseAmount: parseAR,
    icons: Object.keys(ICONS)
  };
  window.Financitapp = Object.assign(window.Financitapp || {}, api);
})();
